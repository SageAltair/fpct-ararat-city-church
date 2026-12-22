import ResetPasswordContent from "./ResetPasswordContent";
export default async function ResetPasswordPage({searchParams}:{searchParams:Promise<{token?:string;error?:string}>}){const p=await searchParams;return <ResetPasswordContent token={p.token??""} invalidLink={Boolean(p.error)}/>}
