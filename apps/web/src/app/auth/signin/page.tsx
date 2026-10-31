import { AuthForm } from "@/components/modules/auth";

type SignInPageProps = {
  searchParams: Promise<{ next?: string | string[] }>;
};

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : "/dashboard";

  return <AuthForm mode="signin" next={next} />;
}
