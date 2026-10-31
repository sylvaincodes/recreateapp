import { AuthForm } from "@/components/modules/auth";

export default function AuthPage() {
  return <AuthForm mode="signup" next="/dashboard" />;
}
