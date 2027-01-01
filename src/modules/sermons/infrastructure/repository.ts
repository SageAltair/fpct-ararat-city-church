import { databasePool } from "@/lib/auth";
import { recordContentAudit } from "@/modules/content/infrastructure/audit";

function dateOnly(value: string | Date) {
  if (value instanceof Date) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  return String(value).slice(0, 10);
}

// Local-only visual test images. Real uploaded media always takes precedence.
// This preview mapping is disabled in production and should be removed after media-library uploads.
function localArticlePreviewImage(title: string): string | null {
  if (process.env.NODE_ENV !== "development") return null;
  const rules: Array<[RegExp, string]> = [
    [/invitation to fear|mwaliko wa kumcha/i, "/test-article-images/fear-of-the-lord.webp"],
    [/desire to know god|tamani kumjua/i, "/test-article-images/desire-to-know-god.webp"],
    [/jonah:|yona:/i, "/test-article-images/jonah-gods-mercy.webp"],
    [/rooted in the word|kukita mizizi/i, "/test-article-images/rooted-in-the-word.webp"],
    [/sent to make disciples|tumetumwa kufanya wanafunzi/i, "/test-article-images/sent-to-make-disciples.webp"],
    [/good news for the whole person|habari njema kwa mwanadamu/i, "/test-article-images/good-news-whole-person.webp"],
    [/a light that serves the city|nuru inayoihudumia jamii/i, "/test-article-images/light-serves-city.webp"],
  ];
  return rules.find(([pattern]) => pattern.test(title))?.[1] ?? null;
}
export async function listSermons(publicOnly = false) {
  const result = await databasePool.query(
    `SELECT id, sermon_number, title, title_sw, preacher, scripture_reference, summary, content,
       audio_url, video_url, featured_image_url, to_char(sermon_date, 'YYYY-MM-DD') AS sermon_date,
       language, status, published_at, created_by, updated_by, created_at, updated_at, content_type
     FROM app.sermons
     WHERE ($1::boolean = false OR status = 'published')
     ORDER BY app.sermons.sermon_date DESC, app.sermons.created_at DESC LIMIT 300`,
    [publicOnly],
  );
  return result.rows.map((row) => ({
    ...row,
    featured_image_url: row.featured_image_url ?? localArticlePreviewImage(row.title),
  }));
}

export async function createSermon(values: Record<string, unknown>, actor: string) {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
    `INSERT INTO app.sermons
      (title,title_sw,preacher,scripture_reference,summary,content,audio_url,video_url,featured_image_url,sermon_date,
       language,status,published_at,created_by,updated_by,content_type)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,
       CASE WHEN $12='published' THEN now() END,$13,$13,$14) RETURNING *`,
    [
      values.title, values.titleSw || null, values.preacher || "FPCT Ararat City Church",
      values.scripture || null, values.summary || null, values.content || null,
      values.audioUrl || null, values.videoUrl || null, values.featuredImageUrl || null, values.sermonDate, values.language,
      values.status, actor, values.contentType || "sermon",
    ],
    );
    const sermon = result.rows[0];
    await recordContentAudit(actor, "content.created", sermon.id, {
      title: values.title, content_type: values.contentType || "sermon", status: values.status,
    }, client);
    await client.query("COMMIT");
    return { ...sermon, sermon_date: dateOnly(sermon.sermon_date) };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function updateSermon(id: string, values: Record<string, unknown>, actor: string) {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
    `UPDATE app.sermons SET title=$2,title_sw=$3,preacher=$4,scripture_reference=$5,summary=$6,
      content=$7,audio_url=$8,video_url=$9,featured_image_url=$10,sermon_date=$11,language=$12,status=$13,
      published_at=CASE WHEN $13='published' THEN coalesce(published_at,now()) ELSE NULL END,
      updated_by=$14,content_type=$15 WHERE id=$1 RETURNING *`,
    [
      id, values.title, values.titleSw || null, values.preacher || "FPCT Ararat City Church",
      values.scripture || null, values.summary || null, values.content || null,
      values.audioUrl || null, values.videoUrl || null, values.featuredImageUrl || null, values.sermonDate, values.language,
      values.status, actor, values.contentType || "sermon",
    ],
    );
    if (!result.rowCount) {
      await client.query("ROLLBACK");
      return null;
    }
    await recordContentAudit(actor, "content.updated", id, {
      status: values.status, content_type: values.contentType || "sermon",
    }, client);
    await client.query("COMMIT");
    const sermon = result.rows[0];
    return { ...sermon, sermon_date: dateOnly(sermon.sermon_date) };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}


export async function listSermonsPage(requestedPage = 1, requestedPageSize = 24) {
  const pageSize = Math.max(1, Math.min(100, Math.floor(requestedPageSize) || 24));
  const counts = await databasePool.query(
    "SELECT count(*)::int AS total, count(*) FILTER (WHERE status='published')::int AS published_total FROM app.sermons",
  );
  const total = Number(counts.rows[0]?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Math.floor(requestedPage) || 1), totalPages);
  const result = await databasePool.query(
    "SELECT id, sermon_number, title, title_sw, preacher, scripture_reference, summary, content, audio_url, video_url, featured_image_url, to_char(sermon_date, 'YYYY-MM-DD') AS sermon_date, language, status, published_at, created_by, updated_by, created_at, updated_at, content_type FROM app.sermons ORDER BY sermon_date DESC, created_at DESC, id DESC LIMIT $1 OFFSET $2",
    [pageSize, (page - 1) * pageSize],
  );
  return {
    sermons: result.rows,
    total,
    publishedTotal: Number(counts.rows[0]?.published_total ?? 0),
    page,
    pageSize,
    totalPages,
  };
}
