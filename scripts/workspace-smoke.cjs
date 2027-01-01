const {createClient}=require('@supabase/supabase-js')
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
if(!url || new URL(url).hostname.split('.')[0] !== process.env.TAXMATE_TEST_PROJECT)throw Error('Set TAXMATE_TEST_PROJECT to the intended Supabase project ref')
const client=k=>createClient(url,k,{auth:{persistSession:false,autoRefreshToken:false}})
const admin=client(process.env.SUPABASE_SERVICE_ROLE_KEY)
async function check(p){const {data,error}=await p;if(error)throw Error(error.code || 'Supabase check failed');return data}
async function test(role,ca){
const user=client(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
const email='taxmate-test-'+crypto.randomUUID()+'@example.com',password=crypto.randomUUID()+'A7!'
const result=await check(admin.auth.admin.generateLink({type:'signup',email,password,options:{data:{name:'TaxMate Test',role}}}))
const id=result.user.id
if(result.user.email!==email)throw Error('mismatch')
try{
console.log(role,'signup passed')
await check(user.auth.verifyOtp({token_hash:result.properties.hashed_token,type:'signup'}))
await check(user.auth.signOut())
await check(user.auth.signInWithPassword({email,password}))
console.log(role,'verification and login passed')
for(const t of ['profiles','users']){
const record=await check(admin.from(t).select(t==='profiles'?'role,is_verified':'role,status,email_verified').eq('id',id).single())

if(record.role!==role)throw Error('wrong role')
const own=await user.from(t).select('role').eq('id',id).single()
if(own.error || own.data?.role !== role)throw Error('role mismatch on own record')
}
const jar=new Map()
const sessionClient=require('@supabase/ssr').createServerClient(url,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{cookies:{getAll:()=>Array.from(jar,([name,value])=>({name,value})),setAll:items=>items.forEach(({name,value})=>jar.set(name,value))}})
const session=(await check(user.auth.getSession())).session
await check(sessionClient.auth.setSession({access_token:session.access_token,refresh_token:session.refresh_token}))
const cookie=Array.from(jar,([name,value])=>name+'='+encodeURIComponent(value)).join('; ')
const base = process.env.TAXMATE_TEST_ORIGIN
if (!['https://taxmateone.vercel.app','http://localhost:3100'].includes(base))throw Error('Unexpected test origin')

const caRole = role==='CA'
const prefix = caRole ? '/ca/' : '/client/'
const sidebar = require('node:fs').readFileSync('src/components/layout/'+(caRole?'CA':'Client')+'Sidebar.tsx','utf8')
const routes = Array.from(sidebar.matchAll(/href: "([^"]+)"/g),m=>m[1]).filter(p=>p.startsWith(prefix))
if(routes.length<20)throw Error('Missing workspace navigation entries')
const other = caRole ? '/client/dashboard' : '/ca/dashboard'
const blocked=await fetch(base+other,{headers:{cookie},redirect:'manual'})
if(![302,303,307,308,403].includes(blocked.status)) throw Error('Cross-role access allowed')
console.log('PASS',role,'cross-role block',blocked.status)
const browser=await require('playwright').chromium.launch({channel:'chrome',headless:true})
try {
  const ctx=await browser.newContext()
  await ctx.addCookies(Array.from(jar,([name,value])=>({name,value:encodeURIComponent(value),url:base})))
  const queue=routes.slice()
  async function visit() {
    while(queue.length){
      const path=queue.shift()
      const page=await ctx.newPage()
      const errors=new Set()
      page.on('pageerror',e=>errors.add(e.name))
      page.on('response',r=>{
        const u=new URL(r.url())
        if(u.origin===base && r.status()>=400 && (u.pathname.startsWith('/api/')||r.request().resourceType()==='script'))
          errors.add(u.pathname+'='+r.status())
      })
      try{
        const response=await page.goto(base+path,{waitUntil:'domcontentloaded',timeout:65000})
        if(!response?.ok()) errors.add('HTTP '+response?.status())
        await page.waitForFunction(()=>document.body.innerText.trim().length>100 && !/checking your session|loading your workspace/i.test(document.body.innerText),null,{timeout:25000})
        await page.waitForLoadState('networkidle',{timeout:12000}).catch(()=>{})
        const finalPath=new URL(page.url()).pathname
        if(!finalPath.startsWith(prefix) && !(role==='CLIENT'&&finalPath.startsWith('/portal/'))) errors.add('redirect='+finalPath)
        if(!await page.locator('.workspace .ws-nav [aria-current="page"]').count()) errors.add('missing active navigation')
        if(path.endsWith('/dashboard')){
          await page.locator('.ws-dashboard').waitFor({timeout:25000})
          if(await page.locator('.ws-tiles a').count()!==4)errors.add('missing dashboard cards')
          await page.getByRole('button',{name:'Open TaxMate help'}).click()
          await page.getByRole('button',{name:caRole?'How do I add a client?':'How do I find a CA?'}).click()
          const href=await page.locator('.tm-thread a').first().getAttribute('href')
          if(!href?.startsWith(prefix))errors.add('wrong help destination')
          await page.keyboard.press('Escape')
        }
        const content=await page.locator('body').innerText({timeout:4000})
        if(/application error|something went wrong|404:|page not found|unexpected error|failed to load|could not load/i.test(content)) errors.add('visible error')
        if(!await page.locator('h1,h2,h3,[role="heading"]').count()) errors.add('missing heading')
      }catch(e){errors.add(e.name)}
      finally {await page.close()}
      if(errors.size)process.exitCode=1
      console.log(errors.size?'FAIL':'PASS',path,Array.from(errors).join(','))
    }
  }
  await Promise.all([visit(),visit()])
}finally{await browser.close()}
await check(user.auth.signOut())
}finally{
await check(admin.auth.admin.deleteUser(id))
for(const t of ['profiles','users'])await check(admin.from(t).delete().eq('id',id).eq('email',email))
if(role==='CA')await check(admin.from('organizations').delete().eq('email',email));console.log(role,'cleaned up')
}}
Promise.allSettled([test('CA'),test('CLIENT')]).then(results=>{for(const result of results)if(result.status==='rejected'){console.error(result.reason.name, result.reason.message.slice(0,90));process.exitCode=1}})
