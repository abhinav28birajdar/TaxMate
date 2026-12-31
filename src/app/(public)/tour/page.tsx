import Link from 'next/link';
import {ArrowRight,Download} from 'lucide-react';

export const metadata = {
  title: 'Product tour | TaxMate',
  description: 'Watch a CA organise tasks and fees, then see how a client reviews their return and invoice.',
};

export default function ProductTour() {
  return <article className="mx-auto max-w-5xl px-5 pb-20 pt-28 sm:pt-36">
    <div className="flex flex-wrap items-center justify-between gap-5">
      <div>
        <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">Product tour · 50 seconds</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">TaxMate in practice</h1>
      </div>
      <Link href="/register" className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white hover:bg-emerald-800">Get started <ArrowRight size={17}/></Link>
    </div>
    <video className="mt-7 aspect-[40/27] w-full overflow-hidden rounded-2xl border bg-black shadow-xl" width={1600} height={1080} controls autoPlay muted loop playsInline preload="metadata" aria-label="TaxMate walkthrough with on-screen captions" aria-describedby="tour-description">
      <source src="/media/taxmate-tour.mp4" type="video/mp4"/>
      <a href="/media/taxmate-tour.mp4">Download the video</a>
    </video>
    <div className="mt-6 flex flex-wrap justify-between gap-5 text-sm leading-6">
      <p id="tour-description" className="max-w-2xl text-muted-foreground">A CA searches for a client, switches between the task board and list, and edits a fee. The client checks assigned work, reviews the draft return and opens billing history. This silent recording uses sample accounts and on-screen captions.</p>
      <a download href="/media/taxmate-tour.mp4" className="inline-flex items-center gap-2 font-semibold text-emerald-700 hover:underline dark:text-emerald-400"><Download size={16}/>Download MP4</a>
    </div>
  </article>;
}
