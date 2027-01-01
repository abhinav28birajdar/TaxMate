type Topic = {
  title: string;
  answer: string;
  match: RegExp;
  public?: string;
  ca?: string;
  client?: string;
};

export const topics: Record<string, Topic> = {
  email: {
    title: 'Why is there an email rate limit?',
    answer: 'The sign-in service limits how many confirmation and reset emails it sends. Check spam and use the latest link. Wait before requesting another email. If it keeps happening, contact support so they can check the sending quota.',
    match: /rate limit|too many|confirmation|verif.*email|resend|no email|didn.t (get|receive)|otp/i,
    public: '/faq', ca: '/ca/support', client: '/client/support',
  },
  password: {
    title: 'How do I reset my password?',
    answer: 'Choose Forgot password on the login page, enter the email you registered with, then follow the newest reset link in your inbox. Keep that link private.',
    match: /forgot|password|reset|locked out/i, public: '/forgot-password',
  },
  listing: {
    title: 'How do I list my practice?',
    answer: 'In your CA workspace, open Public CA Profile and choose Edit Profile. Check “List my practice in Find a CA” and save. Update your city and services so clients can find the practice.',
    match: /list (my|a|our)|public profile|my practice|appear in|visible to clients|advertise/i, ca: '/ca/profile',
  },
  clients: {
    title: 'How do I add a client?',
    answer: 'In Client Management, choose Add Client. Enter their details, check the email address and save. Confirm you have the correct client before sharing any documents.',
    match: /(add|invite|new|manage|onboard).*client/i, ca: '/ca/clients?action=new',
  },
  directory: {
    title: 'How do I find a CA?',
    answer: 'Sign in as a client and open Find & Hire a CA. Search by name, firm or city. Review services and fees, then send a request. The directory only includes practices that chose to be listed.',
    match: /find|hir(e|ing)|search|accountant|directory|my ca|connect (to|with) a ca/i, client: '/client/find-ca',
  },
  vault: {
    title: 'Where can I upload documents?',
    answer: 'Open Document Vault in your workspace and choose Upload. Select the correct client if prompted, choose the file and confirm. Check the vault for the saved document. Please keep files and tax numbers out of this chat.',
    match: /documents?|upload|vault|files?|pdf|statement/i, client: '/client/documents/upload', ca: '/ca/documents',
  },
  calls: {
    title: 'How do I join a video call?',
    answer: 'Open Calls from your workspace and join the scheduled consultation. Give your browser microphone and camera access. If the call cannot connect, check the time and try another network. You can also message your CA to reschedule.',
    match: /camera|microphone|video|call|join|audio|turn 403/i, client: '/client/calls', ca: '/ca/calls',
  },
  meetings: {
    title: 'How do I book a meeting?',
    answer: 'Open Appointments in your workspace. Choose the linked CA or client, a date and a time, then submit the appointment. Check the status there before joining.',
    match: /appointment|book|meeting|consult|reschedule/i, client: '/client/meetings', ca: '/ca/appointments',
  },
  returns: {
    title: 'How do I track an ITR?',
    answer: 'Clients can follow each year in My Tax Returns. CAs manage the stages in Tax Work Dashboard. Check the official acknowledgement to confirm filing with the tax department.',
    match: /\bitr\b|tax return|filing|refund/i, client: '/client/tax-returns', ca: '/ca/income-tax',
  },
  deadlines: {
    title: 'Where are my deadlines?',
    answer: 'Open the Tax Calendar as a CA or Compliance Calendar as a client. The calendar shows recorded deadlines. Confirm statutory dates with your CA or the relevant government portal.',
    match: /deadline|calendar|due date|compliance/i, client: '/client/compliance', ca: '/ca/calendar',
  },
  tasks: {
    title: 'How can I track tasks?',
    answer: 'Open Tasks & Workflow, then select a task to see its details, comments and attachments. Use the filters to find pending or overdue work.',
    match: /task|kanban|workflow/i, client: '/client/tasks', ca: '/ca/tasks',
  },
  messages: {
    title: 'How can I send a message?',
    answer: 'Open Messages in your workspace and choose a linked contact. If your contact is missing, confirm the engagement is active first.',
    match: /chat|messag|talk to my/i, client: '/client/chat', ca: '/ca/chat',
  },
  plans: {
    title: 'What does TaxMate cost?',
    answer: 'Open Pricing & Plans to compare subscription options and trial details. A CA sets their own service fees separately. Review the practice profile before sending a request.',
    match: /trial|subscription|pricing|cost|plans?|free|price/i, public: '/pricing',
  },
  invoices: {
    title: 'Where are my invoices?',
    answer: 'Choose Invoices in the workspace and select a bill to check its amount and payment status. Contact the practice if a payment is missing. This help chat cannot process payments.',
    match: /invoice|billing|receipt|pay(ment)?|bill/i, client: '/client/invoices', ca: '/ca/invoices',
  },
  register: {
    title: 'How do I create an account?',
    answer: 'Choose Register and select the client or CA option that fits your work. Complete the form and follow the email verification instructions. Sign in with the same address to reach your workspace.',
    match: /register|sign ?up|create.*account|join taxmate|get started/i, public: '/register',
  },
  login: {
    title: 'How do I sign in?',
    answer: 'Use the email and password for your TaxMate account. Your account role determines which workspace opens. To use another account, sign out first.',
    match: /sign ?in|log ?in|switch.*account/i, public: '/login',
  },
  assistant: {
    title: 'Where can I ask a tax question?',
    answer: 'Sign in and open Tax Assistant for general tax questions. Leave out personal details and check any advice with your CA before acting on it.',
    match: /tax question|assistant|deduction|tax slab|tax advice/i, client: '/client/ai-assistant', ca: '/ca/ai-assistant',
  },
  support: {
    title: 'How can I get more help?',
    answer: 'I can help with using TaxMate, including accounts, appointments, documents and billing. For a problem with a specific record, sign in and open Support. Keep passwords and tax details private.',
    match: /support|contact|ticket/i, public: '/faq', client: '/client/support', ca: '/ca/support',
  },
};

export function guideTopic(question: string) {
  return Object.keys(topics).find(key => topics[key].match.test(question)) || 'support';
}

export function privateQuestion(question: string) {
  return /@|[A-Z]{5}\s*\d{4}\s*[A-Z]|(?:\d[\s.-]*){6}|[\w-]{25,}|https?:\/\/|(?:password|secret|api[ _-]?key|bearer|otp|token)\s*(?:is\b|[:=]|\s+\S*\d)|\b(?:my name is|my address is|bank account|aadhaar|aadhar|gstin|pan number)\b/i.test(question);
}
