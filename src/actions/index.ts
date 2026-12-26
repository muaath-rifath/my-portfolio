import { defineAction } from 'astro:actions';
import { z } from 'astro/zod';
import { contactEmailTemplate } from '../lib/email-template';

export const server = {
  contact: defineAction({
    accept: 'form',
    input: z.object({ name: z.string().trim().min(2).max(100), email: z.string().trim().email().max(320), phone: z.string().trim().min(7).max(32).nullish().transform(value => value ?? ''), message: z.string().trim().min(10).max(5000), turnstileToken: z.string().min(1).max(2048), idempotencyKey: z.string().uuid() }),
    handler: async (data, { locals }) => {
      const env = locals.runtime?.env as Record<string, string> | undefined;
      if (!env?.TURNSTILE_SECRET_KEY || !env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL) throw new Error('Contact service unavailable');
      const verify = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', headers: {'content-type':'application/x-www-form-urlencoded'}, body: new URLSearchParams({secret:env.TURNSTILE_SECRET_KEY,response:data.turnstileToken}) });
      const result = await verify.json() as {success?:boolean; action?:string};
      if (!verify.ok || !result.success || result.action !== 'contact') throw new Error('Verification failed. Please try again.');
      const response = await fetch('https://api.resend.com/emails', { method:'POST', headers:{authorization:`Bearer ${env.RESEND_API_KEY}`,'content-type':'application/json','Idempotency-Key':`portfolio-contact/${data.idempotencyKey}`}, body:JSON.stringify({from:env.RESEND_FROM_EMAIL,to:env.CONTACT_TO_EMAIL ?? 'hello@muaathrifath.me',reply_to:data.email,html:contactEmailTemplate(data),subject:`Message from ${data.name}`,text:`Name: ${data.name}\nEmail: ${data.email}\nPhone: ${data.phone || 'Not provided'}\n\nMessage:\n${data.message}`}) });
      if (!response.ok) throw new Error('Unable to send your message. Please try again later.');
      return { success:true, message:'Thanks — your message has been sent.' };
    }
  })
};
