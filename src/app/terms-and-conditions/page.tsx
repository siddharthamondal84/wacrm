import type { Metadata } from 'next'
import { LegalLayout } from '@/components/legal/legal-layout'

export const metadata: Metadata = { title: 'Terms and Conditions' }

export default function TermsAndConditionsPage() {
  return <LegalLayout title="Terms and Conditions">
    <section><h2>Product and acceptance</h2><p>conversaflow crm is a product of Datasoft Consulting. These terms describe use of this CRM. By creating an account or using the service, you agree to these terms. If you use the service for an organization, you must have authority to act for it.</p></section>
    <section><h2>Accounts and access</h2><p>Provide accurate account information, keep sign-in credentials secure, and restrict team access to authorized people. Workspace owners manage member permissions and are responsible for activity under their workspace.</p></section>
    <section><h2>Acceptable use</h2><p>Use the service only for lawful business communications. You are responsible for obtaining any required customer permissions, honoring opt-outs, and following applicable privacy, marketing and messaging rules. Do not send spam, misuse customer information, interfere with the service, or attempt to access another workspace.</p></section>
    <section><h2>Connected services</h2><p>WhatsApp features depend on Meta’s WhatsApp Business Platform, its policies and your own Meta account configuration. Supabase provides authentication and storage. Optional AI features use the provider selected by your workspace. Availability and charges for those services are governed by their respective terms and may change independently of this product.</p></section>
    <section><h2>Your content</h2><p>You retain responsibility for contacts, messages, media, templates and other information entered or received in your workspace. You authorize the service to process that content as needed to provide the features you request. Do not upload or send content you lack the right to use.</p></section>
    <section><h2>Service changes and availability</h2><p>Features may be updated to maintain, secure or improve the service. Interruptions can occur, including when connected services are unavailable. Keep copies of information your business needs for its own records.</p></section>
    <section><h2>Questions</h2><p>For questions about these terms, email Datasoft Consulting at <a href="mailto:info@datasoftconsulting.com">info@datasoftconsulting.com</a> or call <a href="tel:7044097802">7044097802</a>. The <a href="/privacy-policy">Privacy Policy</a> explains the product’s handling of personal information.</p></section>
  </LegalLayout>
}
