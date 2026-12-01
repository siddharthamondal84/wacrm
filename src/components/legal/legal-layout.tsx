import Link from 'next/link'
import Image from 'next/image'

export function LegalLayout({ title, children }: { title: string; children: React.ReactNode }) {
  return <main className="min-h-screen bg-background text-foreground">
    <div className="mx-auto max-w-3xl px-6 py-10 sm:py-16">
      <Link href="/login" className="inline-flex items-center gap-3 font-semibold text-foreground hover:text-primary">
        <Image src="/conversaflow-logo.png" width={40} height={40} alt="" unoptimized />
        conversaflow crm
      </Link>
      <p className="mt-3 text-sm text-muted-foreground">A product of Datasoft Consulting</p>
      <h1 className="mt-10 text-3xl font-bold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">Effective 1 December 2026</p>
      <div className="mt-8 space-y-7 text-sm leading-7 text-muted-foreground [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-foreground [&_a]:text-primary [&_a]:underline">{children}</div>
      <footer className="mt-12 flex flex-wrap gap-4 border-t border-border pt-6 text-sm">
        <Link href="/login">Login</Link><Link href="/privacy-policy">Privacy Policy</Link><Link href="/terms-and-conditions">Terms and Conditions</Link>
      </footer>
    </div>
  </main>
}
