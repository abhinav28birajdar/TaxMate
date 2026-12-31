import Link from "next/link";
import { Github } from "lucide-react";
import { Brand } from "./Brand";

const sections = [
  { title: "Platform Navigation", links: [
    ["/for-individuals", "For Individuals"], ["/for-chartered-accountants", "For Chartered Accountants"],
    ["/find-ca","Find a CA"], ["/tour", "Product tour"], ["/about", "About Us"], ["/pricing", "Pricing & Plans"],
    ["/faq", "Frequently Asked Questions"], ["/talk-sales", "Talk to Sales"],
  ] },
  { title: "Legal & Compliance", links: [
    ["/privacy-policy", "Privacy Policy"], ["/terms-of-service", "Terms of Service"],
    ["/refund-policy", "Refund Policy"], ["/security", "Security"], ["/cookie-policy", "Cookie Policy"],
  ] },
];

export function Footer() {
  return (
    <footer className="border-t border-border bg-card text-sm text-muted-foreground">
      <div className="container mx-auto px-5 sm:px-6">
        <div className="grid gap-9 py-12 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Brand />
            <p className="mt-4 max-w-xs leading-6">A shared workspace for chartered accountants and their clients to manage invoices, documents and tax filings.</p>
          </div>
          {sections.map(({ title, links }) => (
            <div key={title}>
              <h2 className="mb-4 text-xs font-semibold uppercase tracking-wider text-white">{title}</h2>
              <ul className="space-y-3">
                {links.map(([href, label]) => (
                  <li key={href}><Link href={href} className="hover:text-emerald-400">{label}</Link></li>
                ))}
              </ul>
            </div>
          ))}
          <div>
            <h2 className="mb-4 text-xs font-semibold uppercase tracking-wider text-white">Project</h2>
            <a href="https://github.com/abhinav28birajdar" className="inline-flex items-center gap-2 hover:text-emerald-400">
              <Github size={16} aria-hidden /> @abhinav28birajdar
            </a>
          </div>
        </div>
        <p className="border-t border-white/10 py-6 text-xs">© {new Date().getFullYear()} TaxMate. Built by Abhinav.</p>
      </div>
    </footer>
  );
}
