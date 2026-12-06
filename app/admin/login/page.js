import AuthForm from "@/components/AuthForm";

/* /admin/login — the admin's own door: the normal sign-in, sent straight
   on to /admin. Access itself is still the `is_admin` flag on the
   profile (checked by app/admin/page.js and by the database), so this
   page grants nothing on its own. */
export const metadata = { title: "Admin sign-in | Welcvm", robots: { index: false, follow: false } };

export default function AdminLoginPage() {
  return <AuthForm mode="login" admin />;
}
