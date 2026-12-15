import {config} from "dotenv";
import {Pool} from "pg";
import {featuredPublications} from "../src/modules/content/presentation/featured-publications";

config({path:".env.local"});

async function main(){
 const connectionString=process.env.DATABASE_MIGRATION_URL;
 if(!connectionString) throw new Error("DATABASE_MIGRATION_URL is required.");
 const pool=new Pool({connectionString,max:1});
 try{
  const client=await pool.connect();
  try{
   await client.query("BEGIN");
   let inserted=0,existing=0;
   for(const item of featuredPublications){
    const found=await client.query(
     "SELECT id FROM app.sermons WHERE title=$1 AND language=$2 AND content_type=$3 LIMIT 1",
     [item.title,item.language,item.type]
    );
    if(found.rowCount){existing++;continue;}
    await client.query(
     "INSERT INTO app.sermons (title,preacher,scripture_reference,summary,content,sermon_date,language,status,published_at,content_type) VALUES ($1,$2,$3,$4,$5,$6::date,$7,'published',now(),$8)",
     [item.title,item.author,item.scripture,item.summary,item.body,item.date,item.language,item.type]
    );
    inserted++;
   }
   await client.query("COMMIT");
   console.log(JSON.stringify({inserted,existing,total:featuredPublications.length}));
  }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
 }finally{await pool.end();}
}
void main().catch(error=>{console.error("Publication seed failed:",error);process.exitCode=1;});
