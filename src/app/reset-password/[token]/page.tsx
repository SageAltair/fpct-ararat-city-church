import ResetPasswordForm from "../ResetPasswordForm";

export default async function ResetPasswordTokenPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ token }, query] = await Promise.all([params, searchParams]);
  const invalidLink = query.error === "INVALID_TOKEN";

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f6f6f2] px-5 py-12 text-[#263b30]">
      <section className="w-full max-w-md border border-[#e1e3dc] bg-white p-7 sm:p-9">
        <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a18450]">FPCT Ararat City Church</p>
        <h1 className="mt-3 font-serif text-3xl">Set your portal password</h1>
        <p className="mt-3 text-sm leading-6 text-[#6c766e]">
          Choose a strong password of at least 12 characters. Submitting this secure link confirms control of your email address and activates your member portal account.
        </p>
        {invalidLink && (
          <p role="alert" className="mt-4 bg-red-50 p-3 text-sm text-red-800">
            This password link is invalid or expired. Request a new invitation from the church office.
          </p>
        )}
        <ResetPasswordForm token={token} />
      </section>
    </main>
  );
}
