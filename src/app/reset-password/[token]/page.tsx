import ResetPasswordContent from "../ResetPasswordContent";

export default async function ResetPasswordTokenPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ token }, query] = await Promise.all([params, searchParams]);
  return <ResetPasswordContent token={token} invalidLink={query.error === "INVALID_TOKEN"} />;
}
