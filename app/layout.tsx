import type { Metadata } from "next";
import "./globals.css";
import { getCurrentUser } from "@/lib/dal/auth";
import { AuthProvider } from "@/contexts/auth-context";
import { Footer } from "@/components/layout/footer";
import { PageViewTracker } from "@/components/page-view-tracker";
import { ToastViewport } from "@/components/layout/toast-viewport";

const THEME_INIT_SCRIPT = `
try {
  var t = localStorage.getItem('theme');
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
} catch (e) {}
`;

export const metadata: Metadata = {
  title: "Joneli Industries Inc.",
  description: "Project engineering, distribution and procurement.",
};

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <AuthProvider initialUser={user}>
          <PageViewTracker />
          <main className="min-h-screen">{children}</main>
          <Footer />
          <ToastViewport />
        </AuthProvider>
      </body>
    </html>
  );
}