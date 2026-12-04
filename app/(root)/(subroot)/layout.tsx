import { getCurrentUser } from "@/lib/dal/auth";
import { Header } from "@/components/layout/header";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();

  return (
    <>
      <Header />
      <main>{children}</main>
    </>
  );
}
