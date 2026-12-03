import type { Metadata } from "next";
import { LoginForm } from "@/components/login-form";
import { Wordmark } from "@/components/ui";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const raw = typeof sp.next === "string" ? sp.next : "/app";
  // Only same-site paths, so the sign-in page can't be used to bounce people elsewhere.
  const next = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/app";
  return (
    <main id="main" className="page-hero" style={{ minHeight: "100svh", display: "grid", placeItems: "center" }}>
      <div className="wrap" style={{ maxWidth: 440 }}>
        <Wordmark />
        <div className="label grey" style={{ marginTop: 28 }}>
          Private workspace
        </div>
        <h1 className="display">Sign in</h1>
        <p className="lead">Lodestar holds confidential research for TrueGrit Capital and VIMANA. Enter the team passcode to continue.</p>
        <LoginForm next={next} />
      </div>
    </main>
  );
}
