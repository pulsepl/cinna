"""Builds Cinna's Supabase Auth email templates. Run: python3 build_templates.py
The generated .html files are what gets pasted into Supabase (Authentication -> Emails) and what the
local stack serves. Links use token_hash so they work on any device and survive email link scanners."""
import pathlib

HERE = pathlib.Path(__file__).parent
HI = "{{ if .Data.first_name }}Hi {{ .Data.first_name }},{{ else }}Hi,{{ end }}"

def button(link, label):
    return (f'<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:999px;background:#2F64A8">'
            f'<a href="{link}" style="display:inline-block;padding:13px 26px;font-size:15px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:999px">{label}</a>'
            f'</td></tr></table>'
            f'<p style="font-size:12px;line-height:1.6;color:#6B7178;margin:16px 0 0;word-break:break-all">Button not working? Paste this link into your browser:<br>'
            f'<a href="{link}" style="color:#2F64A8">{link}</a></p>')

def page(title, heading, body, action="", footnote=""):
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>{title}</title></head>
<body style="margin:0;padding:0;background:#F2F3F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Helvetica,Arial,sans-serif;color:#0C0D0F">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F2F3F5;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border-radius:16px;border:1px solid #E3E6EA">
<tr><td style="padding:32px 32px 0"><div style="font-size:22px;font-weight:700;letter-spacing:-0.03em">c<span style="color:#2F64A8">1</span>nna</div></td></tr>
<tr><td style="padding:8px 32px 0">
<h1 style="font-size:22px;line-height:1.3;margin:20px 0 10px;font-weight:650">{heading}</h1>
<p style="font-size:15px;line-height:1.6;color:#3A3F45;margin:0 0 24px">{body}</p>
{action}
<p style="font-size:13px;line-height:1.6;color:#6B7178;margin:24px 0 0">{footnote}</p>
</td></tr>
<tr><td style="padding:24px 32px 32px"><p style="font-size:12px;line-height:1.6;color:#8A9096;margin:0;border-top:1px solid #E3E6EA;padding-top:16px">Cinna · The world plays together.<br>Cinna will never ask for your password by email.</p></td></tr>
</table></td></tr></table></body></html>
"""

TEMPLATES = {
  "confirmation.html": page("Confirm your Cinna account", "Confirm your email",
      f"{HI}<br>Welcome to Cinna. Confirm this is your email address to finish creating your account.",
      button("{{ .SiteURL }}/app/#/auth/confirm?token_hash={{ .TokenHash }}&type=email", "Confirm my email"),
      "This link expires in 24 hours. If you didn't create a Cinna account, ignore this email and nothing will happen."),
  "recovery.html": page("Reset your Cinna password", "Reset your password",
      f"{HI}<br>Someone asked to reset the password for the Cinna account using this email address.",
      button("{{ .SiteURL }}/app/#/auth/reset?token_hash={{ .TokenHash }}&type=recovery", "Choose a new password"),
      "This link expires in 1 hour and can be used once. If you didn't ask for this, ignore this email: your password hasn't changed."),
  "email_change.html": page("Confirm your new email for Cinna", "Confirm your email change",
      f"{HI}<br>Your Cinna account's email is being changed from <b>{{{{ .Email }}}}</b> to <b>{{{{ .NewEmail }}}}</b>. "
      "We've sent a link to both addresses; the change happens once both are confirmed.",
      button("{{ .SiteURL }}/app/#/auth/confirm?token_hash={{ .TokenHash }}&type=email_change", "Confirm the change"),
      "If you didn't ask for this, don't click the link, and change your password from Settings → Security."),
  "password_changed.html": page("Your Cinna password was changed", "Your password was changed",
      f"{HI}<br>The password for your Cinna account ({{{{ .Email }}}}) was just changed.",
      "", "If this was you, there's nothing to do. If it wasn't, reset your password now from the sign-in page and contact support from the Help centre."),
  "email_changed.html": page("Your Cinna email address was changed", "Your email address was changed",
      f"{HI}<br>The email address on your Cinna account was changed to <b>{{{{ .Email }}}}</b>.",
      "", "If you didn't make this change, contact support from the Help centre straight away."),
}

for name, html in TEMPLATES.items():
    (HERE / name).write_text(html)
print("wrote", ", ".join(TEMPLATES))
