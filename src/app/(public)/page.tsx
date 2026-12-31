import Link from 'next/link';
import { ArrowUpRight, FolderCheck, MessagesSquare, UserRoundSearch } from 'lucide-react';
import { HeroSection } from '@/components/landing/HeroSection';

export const metadata = {
  title: 'TaxMate — Tax management for CAs and clients',
  description: 'Find a chartered accountant, organise documents and track GST, income tax returns and invoices together.',
};

const steps = [
  { Icon:UserRoundSearch, title:'Choose a CA', text:'Search by city, language or service. Read the practice profile and send a request with your budget.' },
  { Icon:FolderCheck, title:'Share your records', text:'Upload documents to your workspace and check the task list for anything your CA still needs.' },
  { Icon:MessagesSquare, title:'Review your return', text:'Ask questions in the same workspace, check your draft and share feedback with your CA.' },
];

export default function HomePage() {
  return <>
    <HeroSection />
    <section className="tm-section" id="how-it-works">
      <h2>From the first message<br/>to the final review.</h2>
      <div className="tm-steps">
        {steps.map(({Icon,title,text}) => <article key={title}><Icon size={28}/><h3>{title}</h3><p>{text}</p></article>)}
      </div>
    </section>
    <section className="tm-section tm-preview">
      <div><h2>Two views of the same work.</h2>
        <p>See how a CA manages requests and how a client checks a return. The tour uses sample records.</p>
        <Link href="/for-chartered-accountants">Explore the CA workspace <ArrowUpRight/></Link>
        <Link href="/for-individuals">Explore the client workspace <ArrowUpRight/></Link>
      </div>
      <video controls playsInline muted loop preload="metadata" width="1600" height="1080" aria-label="TaxMate walkthrough with on-screen captions" src="/media/taxmate-tour.mp4#t=0.1"/>
    </section>
    <section className="tm-section tm-help">
      <h2>Before you get started</h2>
      <details><summary>How do I find a CA near me?</summary><p>Open <Link href="/find-ca">Find a CA</Link> and search for your city. Only practices that have chosen to list their profiles appear in the public directory.</p></details>
      <details><summary>Can I list my practice?</summary><p>Sign in as a CA, open Public CA Profile and choose Edit Profile. Add your services and location, then turn on the listing option and save.</p></details>
      <details><summary>Where do I see my invoices?</summary><p>Sign in to the client portal and open Invoices to see charges, payment status and previous invoices.</p></details>
      <Link className="tm-play" href="/pricing">Explore plans <ArrowUpRight size={18}/></Link>
    </section>
  </>;
}
