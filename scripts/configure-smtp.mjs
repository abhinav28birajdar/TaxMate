// Run from a trusted workstation only. Do not add the management token to Vercel.
const { RESEND_FROM_EMAIL:sender, RESEND_API_KEY:password, SUPABASE_ACCESS_TOKEN:token } = process.env;
const ref = 'bjlwgvnettayyjzdbhir';
if (process.env.NEXT_PUBLIC_SUPABASE_URL !== 'https://' + ref + '.supabase.co') throw Error('Unexpected project');
if (!sender || !/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(sender) || !password?.startsWith('re_') || /placeholder|mock/i.test(password)) {
  console.error('A verified Resend sender and server API key are required.');
  process.exit(1);
}
const settings = {
  smtp_admin_email:sender, smtp_host:'smtp.resend.com', smtp_port:'587',
  smtp_user:'resend', smtp_sender_name:'TaxMate', smtp_pass:password,
};
if (!process.argv.includes('--apply')) {
  console.log('Sender format checked. Verify the sending domain in Resend before applying.');
  process.exit(0);
}
if (!token) throw Error('A local SUPABASE_ACCESS_TOKEN is required for --apply');
const url = 'https://api.supabase.com/v1/projects/'+ref+'/config/auth';
const headers = { Authorization:'Bearer '+token, 'Content-Type':'application/json' };
const options = {headers,redirect:'error',cache:'no-store'};
const response = await fetch(url,{...options,method:'PATCH',body:JSON.stringify(settings)});
if (!response.ok) throw Error('Could not update SMTP settings, status '+response.status);
const verify = await fetch(url,options);
if (!verify.ok) throw Error('Could not verify SMTP settings');
const applied = await verify.json();
for (const field of ['smtp_admin_email','smtp_host','smtp_port','smtp_user','smtp_sender_name']){
  if (String(applied[field]) !== settings[field]) throw Error('SMTP configuration mismatch in '+field);
}
console.log('SMTP settings stored. Delivery requires a separate inbox test.');
