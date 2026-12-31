"use client";

import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check, CirclePlay, FileText, MessageCircle, Paperclip, PieChart, Search, Video } from "lucide-react";
import { useAuth } from "@/hooks/UnifiedAuthContext";
import { getDashboardPathForRole } from "@/lib/auth-routing";
import { Portrait } from "./Portraits";

export function HeroSection() {
  const { role, session } = useAuth();
  const dashboard = getDashboardPathForRole(role);
  const find = session ? "/client/find-ca" : "/find-ca";
  const practice = session && role !== "CLIENT";
  return (
    <section className="tm-hero">
      <div className="tm-intro">
        <div className="tm-face tm-left" aria-hidden><Portrait/><span><FileText size={18}/> Draft ready</span></div>
        <div className="tm-face tm-right" aria-hidden><Portrait client/><span><Check size={19}/> Looks good!</span></div>
        <div className="tm-eyebrow"><span/> TaxMate 3.0 <b>·</b> For CAs and clients</div>
        <h1>Tax work, <br/>sorted <em>together.<svg viewBox="0 0 360 18" preserveAspectRatio="none" aria-hidden><path d="M4 14 Q180 -5 356 10" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round"/></svg></em></h1>
        <p>Find a chartered accountant, share documents and review tax returns in one place.</p>
        <div className="tm-actions">
          <Link className="tm-main" href={session ? dashboard : "/register"}>{session ? "Open workspace" : "Get started free"}<ArrowRight size={18}/></Link>
          <Link href={practice ? "/ca/profile" : find}><Search size={17}/>{practice ? "My practice" : "Find a CA"}</Link>
        </div>
        {!session && <small>14-day free trial <i/> No credit card required <i/> Cancel anytime</small>}
      </div>
      <Link href="/tour" className="tm-panels" aria-label="Watch the 50-second TaxMate product tour">
        <article><strong><FileText/> Documents <ArrowUpRight/></strong>
          {["Form 16.pdf", "Bank statement.pdf", "Rent receipts.pdf"].map((file,i)=><div className="tm-file" key={file}><b>PDF</b><span>{file}<small>{["Income tax","Banking","Deductions"][i]}</small></span><Check/></div>)}
        </article>
        <article><strong><PieChart/> Filing progress <ArrowUpRight/></strong>
          <div className="tm-chart"><div><b>75%</b><small>Complete</small></div></div>
          <div className="tm-key"><span>3 steps done</span><span>1 in review</span></div>
        </article>
        <article><strong><MessageCircle/> Messages <Video/></strong>
          <div className="tm-chat"><Portrait/><span>Your draft is ready to review.</span></div>
          <div className="tm-chat"><Portrait client/><span>Thanks! I’ll check it today.</span></div>
          <div className="tm-message"><Paperclip size={15}/> Write a message <ArrowRight size={17}/></div>
        </article>
      </Link>
      <Link className="tm-play" href="/tour"><CirclePlay size={20}/> Watch the 50-second tour</Link>
    </section>
  );
}
