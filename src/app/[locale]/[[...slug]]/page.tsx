import { notFound } from "next/navigation";
import PublicPageContent from "../../PublicPageContent";
import LoginPage from "../../login/page";
import RegisterPage from "../../register/page";
import ResetPasswordContent from "../../reset-password/ResetPasswordContent";
import PublicVisitorPage from "../../components/PublicVisitorPage";

type Props = { params: Promise<{ locale: string; slug?: string[] }>; searchParams: Promise<{ error?: string }> };

export default async function LocalizedPage({ params, searchParams }: Props) {
  const [{ locale, slug = [] }, query] = await Promise.all([params, searchParams]);
  if (locale !== "sw" && locale !== "en") notFound();
  const path = slug.join("/");
  if (path === "") return <PublicPageContent page="home" />;
  if (path === "about") return <PublicPageContent page="about" />;
  if (path === "ministries") return <PublicPageContent page="ministries" />;
  if (path === "church-life") return <PublicPageContent page="church-life" />;
  if (path === "resources") return <PublicPageContent page="resources" />;
  if (path === "visit") return <PublicVisitorPage page="visit" />;
  if (path === "contact") return <PublicVisitorPage page="contact" />;
  if (path === "login") return <LoginPage />;
  if (path === "register") return <RegisterPage />;
  if (path === "reset-password") return <ResetPasswordContent token="" invalidLink={Boolean(query.error)} />;
  if (slug[0] === "reset-password" && slug[1]) return <ResetPasswordContent token={slug[1]} invalidLink={query.error === "INVALID_TOKEN"} />;
  notFound();
}
