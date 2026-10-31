import { AuthForm } from "@/components/modules/auth";

export default function SignUpPage() {
  return <AuthForm mode="signup" next="/dashboard" />;
}
