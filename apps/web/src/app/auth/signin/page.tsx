import { AuthForm } from "@/components/modules/auth";

export default function SignInPage() {
  return <AuthForm mode="signin" next="/" />;
}
