export const filingStages = ['Collecting records','In preparation','Review & approval','Submitted'] as const;
export function stageIndex(status:string) {
  switch(status) {
    case 'SUBMITTED': case 'ACKNOWLEDGED': case 'COMPLETED': return 3;
    case 'UNDER_REVIEW': case 'CLIENT_APPROVAL_PENDING': case 'CLIENT_APPROVED': return 2;
    case 'IN_PROGRESS': case 'CHANGES_REQUESTED': return 1;
    case 'NOT_STARTED': case 'DOCUMENT_COLLECTION': return 0;
    default: return -1;
  }
}
export function summarizeFilings(filings:{status:string}[]) {
  const counts = filingStages.map(()=>0);
  for (const item of filings) {
    const stage = stageIndex(item.status);
    if (stage >= 0) counts[stage]++;
  }
  return counts;
}
export type Overview = {
  practice:boolean;
  practiceName:string | null;
  clients:number;
  documents:number;
  openTasks:number;
  collected:number;
  stages:number[];
  latestReturn: {id:string; year:string; form:string; status:string; tax:number|null; refund:number|null} | null;
  deadlines:{id:string;title:string;due_date:string}[];
  tasks:{id:string;title:string;due_date:string|null}[];
  activity:{id:string;title:string;kind:'document'|'return'|'payment';date:string}[];
  meetings:{id:string;title:string;start_time:string;status:string}[];
};

export function inr(value:number|null) {
  return value === null ? '—' : value.toLocaleString('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0,maximumFractionDigits:2});
}
