require('dotenv').config();
const express = require('express');
const nodemailer = require('nodemailer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const app = express();
app.use(express.json({limit:'30kb'}));
app.use(express.static(path.join(__dirname,'public')));
const ALLOWED_EMAIL=(process.env.ALLOWED_EMAIL||'ozentimeozen@gmail.com').toLowerCase();
const SECOND_PASSWORD=process.env.SECOND_PASSWORD;
const DATA_DIR=process.env.OZENTIME_DATA_DIR||path.join(__dirname,'data');
const OTP_TTL=5*60*1000;
const sessions=new Map(), otps=new Map();
if(!SECOND_PASSWORD) console.warn('WARNING: Set SECOND_PASSWORD in .env before running.');
function records(){fs.mkdirSync(DATA_DIR,{recursive:true});return fs.readdirSync(DATA_DIR).filter(f=>f.endsWith('.json')).map(f=>{try{return JSON.parse(fs.readFileSync(path.join(DATA_DIR,f),'utf8'))}catch{return null}}).filter(Boolean)}
function saveRecord(r){fs.mkdirSync(DATA_DIR,{recursive:true});fs.writeFileSync(path.join(DATA_DIR,r.id+'.json'),JSON.stringify(r,null,2),{mode:0o600});}
function token(req){return req.headers.authorization?.replace(/^Bearer\s+/i,'')||'';}
function auth(req,res,next){const t=token(req),s=sessions.get(t);if(!s||s.expires<Date.now()){sessions.delete(t);return res.status(401).json({error:'Session expired. Please sign in again.'});}next();}
function transporter(){if(!process.env.SMTP_HOST||!process.env.SMTP_USER||!process.env.SMTP_PASS)throw new Error('SMTP settings missing in .env');return nodemailer.createTransport({host:process.env.SMTP_HOST,port:Number(process.env.SMTP_PORT||587),secure:process.env.SMTP_SECURE==='true',auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS}});}
app.post('/api/request-otp',async(req,res)=>{try{const email=String(req.body.email||'').trim().toLowerCase();if(email!==ALLOWED_EMAIL)return res.status(403).json({error:'Email not approved.'});const code=String(crypto.randomInt(100000,1000000));otps.set(email,{hash:crypto.createHash('sha256').update(code).digest('hex'),expires:Date.now()+OTP_TTL,tries:0});await transporter().sendMail({from:process.env.MAIL_FROM||process.env.SMTP_USER,to:email,subject:'Ozentime Command Center verification code',text:`Your Ozentime verification code is ${code}. It expires in 5 minutes. If you did not request this, ignore this email.`});res.json({ok:true,message:'Verification code sent.'});}catch(e){console.error(e);res.status(500).json({error:'Unable to send verification email. Check SMTP configuration.'});}});
app.post('/api/verify-otp', (req,res)=>{const email=String(req.body.email||'').trim().toLowerCase(),code=String(req.body.code||'');const o=otps.get(email);if(email!==ALLOWED_EMAIL||!o||o.expires<Date.now()||o.tries>=5)return res.status(400).json({error:'Code expired or unavailable.'});o.tries++;const h=crypto.createHash('sha256').update(code).digest('hex');if(!crypto.timingSafeEqual(Buffer.from(h),Buffer.from(o.hash)))return res.status(400).json({error:'Incorrect verification code.'});otps.delete(email);req._verified=email;const proof=crypto.randomBytes(24).toString('hex');otps.set('proof:'+proof,{email,expires:Date.now()+5*60*1000});res.json({ok:true,proof});});
app.post('/api/verify-password',(req,res)=>{const proof=String(req.body.proof||''),password=String(req.body.password||''),p=otps.get('proof:'+proof);if(!p||p.expires<Date.now())return res.status(400).json({error:'Verification session expired.'});otps.delete('proof:'+proof);if(!SECOND_PASSWORD||password!==SECOND_PASSWORD)return res.status(401).json({error:'Incorrect second password.'});const t=crypto.randomBytes(32).toString('hex');sessions.set(t,{email:p.email,expires:Date.now()+8*60*60*1000});res.json({ok:true,token:t});});
app.get('/api/feedback',auth,(req,res)=>res.json(records().sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt))));
app.patch('/api/feedback/:id',auth,(req,res)=>{const f=path.join(DATA_DIR,req.params.id+'.json');if(!fs.existsSync(f))return res.status(404).json({error:'Feedback not found'});const r=JSON.parse(fs.readFileSync(f,'utf8'));if(typeof req.body.reply==='string')r.reply=req.body.reply.slice(0,5000);if(['received','reviewing','replied','published'].includes(req.body.status))r.status=req.body.status;if(typeof req.body.publicDisplay==='boolean')r.publicDisplay=req.body.publicDisplay;r.updatedAt=new Date().toISOString();saveRecord(r);res.json({ok:true,record:r});});
const port=Number(process.env.PORT||8787);app.listen(port,'0.0.0.0',()=>console.log(`Ozentime auth/backend running on port ${port}`));
