# Writes every page of Campazz except the app itself, plus vercel.json, the sitemap and the icon. Run it from campus/: python3 ../tools/connect/make-pages.py
import json,os
OLD=["campus-connect-xi-ivory.vercel.app","campus-konnect-app.vercel.app"]
A="https://campazz.vercel.app"; PF="https://portfolio-website-ten-chi-dtuh5a5jog.vercel.app/"
wr=lambda f,s:open(f,"w",encoding="utf-8",newline="\n").write(s)
D="What you want to do next, someone has already done. Find them and ask how it really went."
def head(t,d,extra=""): return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<title>{t}</title>
<meta name="description" content="{d}" />
<meta name="theme-color" content="#0b5d4b" />
{extra}<link rel="icon" type="image/svg+xml" href="/img/icon.svg" />
<link rel="apple-touch-icon" href="/img/icon-180.png" />
<link rel="manifest" href="/manifest.webmanifest" />
<script src="/js/theme.js"></script>
<link rel="stylesheet" href="/css/app.css" />
</head>
'''
og=f'''<link rel="canonical" href="{A}/" />
<meta property="og:title" content="Campazz" />
<meta property="og:description" content="{D}" />
<meta property="og:type" content="website" />
<meta property="og:url" content="{A}/" />
<meta property="og:site_name" content="Campazz" />
<meta property="og:image" content="{A}/img/share.png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:alt" content="Campazz. {D}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-title" content="Campazz" />
<link rel="preload" href="/fonts/bricolage.woff2" as="font" type="font/woff2" crossorigin />
<script type="application/ld+json">{json.dumps({"@context":"https://schema.org","@graph":[{"@type":"WebSite","@id":A+"/#site","name":"Campazz","url":A+"/","description":D,"inLanguage":"en","publisher":{"@id":A+"/#org"}},{"@type":"Organization","@id":A+"/#org","name":"Campazz","url":A+"/","logo":A+"/img/icon-512.png","founder":{"@type":"Person","name":"Chennuru Tejith","url":PF}}]})}</script>
'''
wr("index.html",head("Campazz",D,og)+'''<body>
<noscript><div class="page"><h1>Campazz</h1><p>'''+D+'''</p><p>Campazz needs JavaScript. Turn it on in your browser and reload.</p><p><a href="/about.html">About</a>, <a href="/help.html">help</a>, <a href="/privacy.html">privacy</a>, <a href="/terms.html">terms</a> and <a href="/contact.html">contact</a></p></div></noscript>
<div id="app"><div class="wait"><img src="/img/icon.svg" alt="Loading Campazz" width="64" height="64" /></div></div>
<script src="/js/api.js"></script>
<script src="/js/cv.js"></script>
<script src="/js/more.js"></script>
<script src="/js/drop.js"></script>
<script src="/js/app.js"></script>
</body>
</html>
''')
SITE=[("about.html","About"),("help.html","Help"),("contact.html","Contact and complaints"),("terms.html","Terms"),("rules.html","Rules"),("privacy.html","Privacy"),("safety.html","Safety"),("security.html","Security"),("delete.html","Delete your account")]
WHEN="27 December 2026"
def SHARE(t,d,f):
    if f=="404.html": return '<meta name="robots" content="noindex" />\n'
    return f'''<link rel="canonical" href="{A}/{f}" />
<meta property="og:title" content="{t}: Campazz" />
<meta property="og:description" content="{d}" />
<meta property="og:type" content="website" />
<meta property="og:url" content="{A}/{f}" />
'''+og[og.index('<meta property="og:site_name"'):og.index('<meta name="mobile-web-app-capable"')]
FOOT='<footer class="frontfoot"><nav aria-label="About Campazz">'+"".join(f'<a href="/{f}">{t}</a>' for f,t in SITE)+f'</nav><p>Made by a student, <a href="{PF}">Chennuru Tejith</a>. Not run or endorsed by any university.</p></footer>'
def page(f,t,d,body): wr(f,head(f"{t}: Campazz",d,SHARE(t,d,f))+f'''<body>
<div class="page">
<header><a class="brand" href="/"><img src="/img/icon.svg" alt="" />Campazz</a></header>
<main>
<h1>{t}</h1>
{body}
</main>
{FOOT}
</div>
</body>
</html>
''')
DR='<p class="draft"><b>These pages haven\'t been checked by a lawyer yet.</b> They will be before Campazz opens beyond its first group of students.</p>'
page("rules.html","Rules","What you may and may not do on Campazz, and what happens when someone breaks a rule.",DR+f'''
<h2>To join</h2><ul><li><b>Be 18 or over,</b> and use your own university email address.</li><li><b>Have one account.</b> Don't share it, and don't pretend to be someone else.</li></ul>
<h2>When you post</h2><ul><li><b>Post only what's true.</b> For an internship, name the company, say what it pays, and say how you know about it. Only list things you have really done.</li><li><b>Confirm only what you saw yourself.</b> Don't confirm something as a favour, and don't list a place just to confirm a friend.</li><li><b>Keep reality checks fair.</b> Say what happened to you at that company. Don't name or insult anyone, and don't write one about a place you never worked.</li><li><b>Never ask anyone for money.</b> That includes registration fees, deposits and "guaranteed" placements.</li><li><b>Keep private things private.</b> Don't post phone numbers, addresses, or a photo of someone who hasn't said yes. Don't share what a company would call confidential.</li><li><b>Share only photos you took or may use.</b> No nudity, violence or hateful images.</li><li><b>No academic cheating.</b> No assignments for sale and no leaked papers.</li></ul>
<h2>In circles and teams</h2><ul><li><b>Say what a team is really for,</b> and close the post when you've found people.</li><li><b>Keep daily lines about your own work.</b> Leave out other people's private business and anything confidential.</li><li><b>If you start a sprint,</b> say honestly what people will do each day.</li><li><b>Never charge anyone to join a team, a sprint or a circle.</b></li></ul>
<h2>When you talk to people</h2><ul><li><b>Stop when someone says no.</b> Don't keep asking, here or anywhere else.</li><li><b>No harassment, threats, hate or sexual messages.</b></li><li><b>Take care off the app too.</b> Check a company yourself before you send documents or go to an interview.</li></ul>
<h2>If someone breaks a rule</h2><p>Report the post, comment, reality check, profile or message. A moderator sees the reported words and the reason, and for a post its photo, but not the rest of a chat. The person you report isn't told it was you. Moderators can hide a post, comment or reality check, or suspend an account. A suspended address can't be used to join again.</p><p>If you're in danger, contact the police or your university's security first. Reports here aren't watched around the clock.</p>
<h2>If something on a profile is false</h2><p>Press "I doubt this" next to it, and a moderator will look. If it's false, it comes off the profile. Everything that person confirmed for other people comes off too, and they can't confirm anyone again.</p>
<h2>What "confirmed" means</h2><p>It means people who list the same place for the same time say it's right. Campazz doesn't check with the company, so treat it as a good sign and not as proof. "Not confirmed yet" doesn't mean something is untrue. It may only mean that nobody else from there has joined.</p><p>If you work at a company and a reality check about it is wrong, <a href="{PF}#contact">contact Tejith</a>. You don't need an account.</p>
<h2>Complaints</h2><p>If you think a moderator got it wrong, or a report wasn't dealt with, see <a href="/contact.html">contact and complaints</a>.</p>''')
page("privacy.html","Privacy","What Campazz keeps about you, why, who can see it, how long it stays, and how to get a copy or delete it.",f'''<p class="when">Last changed {WHEN}</p>'''+DR+f'''
<h2>The short version</h2><ul><li>We keep what you put in, so other students can find and talk to you.</li><li>We don't sell it, show adverts or follow you around the internet.</li><li>Other members never see your email address.</li><li>You can download a copy, or delete everything, in Settings.</li></ul>
<h2>Who runs this</h2><p><a href="{PF}">Chennuru Tejith</a>, a student in India, decides what is kept and why. It isn't run or endorsed by any university. To reach him, see <a href="/contact.html">contact and complaints</a>.</p>
<h2>What is kept, and why</h2>
<table><thead><tr><th scope="col">What</th><th scope="col">Why</th></tr></thead><tbody>
<tr><td><b>Your email address</b></td><td>To sign you in, and to work out your university</td></tr>
<tr><td><b>Your profile:</b> name, year, school, what you want to do, what you've done, and any photo or LinkedIn link</td><td>So people can find you and know who they're talking to</td></tr>
<tr><td><b>What you write and share:</b> posts, photos, comments, answers, interview notes, reality checks, team messages and daily lines, including who wrote the unnamed ones</td><td>To show it to the people you chose, and to deal with reports</td></tr>
<tr><td><b>Requests and chats</b></td><td>To deliver them</td></tr>
<tr><td><b>The Friday Drop,</b> if you join: how many people you'd talk to, who you were given, what you answered and what you wrote</td><td>To find you someone, and never the same person twice</td></tr>
<tr><td><b>Times you're free to talk,</b> times you book, and the question you send</td><td>To arrange the talk</td></tr>
<tr><td><b>Your likes, saved posts, circles, teams and sprints,</b> and what you've confirmed for others</td><td>To run those parts of the app</td></tr>
<tr><td><b>The daily reminder,</b> if you turn it on: the time, your time zone, and the address your browser gives us for sending it</td><td>To send it</td></tr>
<tr><td><b>Alerts, blocks and reports</b></td><td>To tell you what's new, and to keep people safe</td></tr>
<tr><td><b>Technical records:</b> the companies that run our servers note things like your IP address, browser and the time</td><td>To keep the service running and stop attacks</td></tr>
</tbody></table>
<p>We ask you to agree when you join, and that is why we may use your details. You can change your mind at any time by turning a part off, such as the Friday Drop, or by deleting your account. We keep reports and suspended addresses because we have to protect other people.</p>
<p>Please don't add private things such as your health, religion, caste or ID numbers. Campazz doesn't need them.</p>
<h2>Who can see it</h2><ul><li><b>If you join a sprint:</b> everyone in it sees your profile and your daily lines, even if your profile is only for your university.</li><li><b>Your profile and posts:</b> everyone on Campazz, or only your university, as you choose. If you post or comment in public, your profile shows to everyone too.</li><li><b>Your likes:</b> the person whose post it is. Others see only the number.</li><li><b>What you save:</b> only you.</li><li><b>Your campus circle:</b> only people at your university, and moderators.</li><li><b>Which circles you've joined:</b> only you. Others see how many people joined.</li><li><b>What you're working on and your daily lines:</b> anyone who can see your profile.</li><li><b>When you ask to join a team:</b> the person who posted sees your note and your profile. Other members don't.</li><li><b>What you confirm:</b> everyone who can see both of you sees your name next to it. Others see only the number.</li><li><b>An unnamed reality check:</b> other members see the company, your answers and the month, but not your name or role. Moderators can see who wrote it if it's reported. If few people list that company, someone could still guess.</li><li><b>The Friday Drop:</b> the one person you're given sees your profile. What you answered is shown only if you both say yes. Others see only how many people are in.</li><li><b>When you're free to talk:</b> anyone who can see your profile, or only your university, as you choose. Others see which times are taken, but only you see who took them.</li><li><b>A saved answer:</b> only the two of you, until you both agree. Then everyone on Campazz can read it. The person who gave it decides whether their name shows. Either of you can take it down.</li><li><b>An unnamed interview note:</b> other members see the company, the role, the month and what you wrote. Moderators can see who wrote it if it's reported.</li><li><b>A team room:</b> only the people on that team.</li><li><b>Your chats:</b> only the two people in them. If a message is reported, moderators see that message.</li><li><b>Tejith</b> runs the database, so he could technically read what's in it, including chats.</li></ul>
<p>Photos are shrunk on your device before they're sent, which also removes hidden details such as where they were taken. A link to a photo works for up to an hour after it's opened, even if the post is deleted or you block someone.</p>
<h2>If you upload a CV</h2><p>You never have to. If you do, the PDF is read on your own device and never sent to us. Your email address, phone number and web links are taken out, and so are lines labelled as private details, such as "Date of birth:" or "Address:". The rest of the words, including your name, go to an AI run by Cloudflare, which sends back what it found. You then choose what goes on your profile. We don't keep the CV or its words, only a note that you used this, for about a day, to limit how often it's used. The AI can make mistakes, and it doesn't check whether anything is true.</p>
<h2>If you ask for question ideas</h2><p>When you press "Suggest questions", your goal and what the other person has listed as done go to the same AI, without names. It can get things wrong, so check what it writes. You can report bad suggestions there. We keep only a count for about a day.</p>
<h2>Cookies and what stays in your browser</h2><p>We don't use cookies, adverts or visitor tracking. Your browser keeps a sign-in record, your colour setting, which chats and circles you've read, which Friday Drops you've opened, and who you asked to confirm something. Signing out removes the sign-in record. Clearing the site's data in your browser removes all of it.</p>
<h2>Other companies involved</h2><p>They work with the data only to run these parts of Campazz:</p><ul><li><b>Supabase</b> stores the data in Mumbai, India, wherever you live.</li><li><b>Google (Gmail)</b> delivers the email with your sign-in code, so it handles your email address.</li><li><b>Vercel</b> hosts the app.</li><li><b>Cloudflare</b> runs the AI that reads a CV and suggests questions, only if you use them. It says it doesn't keep the words or train AI on them.</li><li><b>Your browser's maker</b> (Google, Apple, Mozilla or Microsoft) delivers the daily reminder, only if you turn it on. The reminder has no words in it.</li></ul><p>Google, Vercel and Cloudflare may handle these outside India. We'd give details to the police or a court only if the law requires it.</p>
<h2>How long it stays</h2><table><thead><tr><th scope="col">What</th><th scope="col">How long</th></tr></thead><tbody>
<tr><td>Your profile and what you share</td><td>Until you delete it, or your account</td></tr>
<tr><td>Alerts</td><td>180 days</td></tr>
<tr><td>Times to talk, and who booked them</td><td>90 days after the talk</td></tr>
<tr><td>What you wrote for a Friday Drop</td><td>30 days after it closes. If a chat opened, it stays there as a message</td></tr>
<tr><td>The note that you used the AI</td><td>About a day</td></tr>
<tr><td>A report, once it's dealt with</td><td>A year</td></tr>
<tr><td>The email address of a suspended account</td><td>As long as Campazz runs, so it can't be used to join again</td></tr>
</tbody></table>
<h2>What you can ask for</h2><ul><li><b>A copy.</b> Settings, then "Download my data".</li><li><b>A correction.</b> Change your profile yourself, or ask us.</li><li><b>Deletion.</b> Delete any single thing yourself, or <a href="/delete.html">your whole account</a>. That also removes your chats as the other person sees them. If someone reported you, the reported words stay for the time shown above.</li><li><b>To stop.</b> Turn off the Friday Drop or the reminder, or choose to be seen only by your own university.</li><li><b>Someone to act for you.</b> You can name a person to use these rights if you die or can't do it yourself. Write to us.</li></ul>
<p>We answer within 7 days. If you live in the UK or the European Union, you also have the rights your own law gives you.</p>
<h2>How it's protected</h2><p>Everything travels over an encrypted connection, there are no passwords to steal, and the database itself decides who may see what. More on the <a href="/security.html">security page</a>. No system is perfect. If your details are ever exposed, we'll tell you what happened and what to do, and tell the authorities where the law says so.</p>
<h2>Under 18s</h2><p>Campazz is only for people aged 18 or over. If you think someone younger has joined, tell us and we'll remove the account.</p>
<h2>If this page changes</h2><p>We change the date at the top. If it's a big change, we'll tell you in the app before it starts.</p>
<h2>Questions and complaints</h2><p>Start with <a href="/contact.html">contact and complaints</a>. If you're not happy with the answer, you can go to the data protection authority where you live. In India that is the Data Protection Board, and in the UK it's the <a href="https://ico.org.uk/make-a-complaint/" rel="noopener">Information Commissioner's Office</a>.</p>''')
page("terms.html","Terms","The agreement between you and Campazz, in plain words.",f'''<p class="when">Last changed {WHEN}</p>'''+DR+f'''
<p>By joining, you agree to this page and to the <a href="/rules.html">rules</a>. The <a href="/privacy.html">privacy page</a> says what happens to your details.</p>
<h2>What Campazz is</h2><p>A free place for university students and staff to find people who have done what they want to do, and talk to them. It is run by <a href="{PF}">Chennuru Tejith</a>, a student in India. It is new, so parts may change, break or stop.</p>
<h2>Who can use it</h2><p>You have to be 18 or over, use your own university email address, and have one account. Keep your inbox safe, because anyone who can read it can sign in as you.</p>
<h2>What you write is yours</h2><p>You keep all rights to it. You let Campazz store it and show it to the people you chose, for as long as it's on Campazz. That ends when you delete it. Post only what you have the right to share.</p>
<h2>What you may not post</h2><p>Along with the <a href="/rules.html">rules</a>, the law doesn't allow anything that:</p><ul><li>is obscene, or sexual content involving children</li><li>shares someone's private details or images without their agreement</li><li>harasses, threatens or insults someone for who they are, or stirs up hate or violence</li><li>pretends to be someone else, or passes on something you know is false</li><li>copies work that isn't yours</li><li>contains a virus, a scam, or gambling for money</li><li>threatens the country's security or public order</li></ul>
<p>Don't try to break in, copy members' details in bulk, or send the same message to many people.</p>
<h2>What people tell you</h2><p>Everything here is one person's experience. It isn't professional advice, and Campazz doesn't promise it's right. "Confirmed" means other members said so, not that we checked. Check for yourself before you spend money, sign something or accept an offer. Campazz doesn't employ anyone, doesn't run the internships people post, and never charges for them.</p>
<h2>The AI parts</h2><p>An AI can read your CV and suggest questions, if you ask it to. It makes mistakes, so check what it writes.</p>
<h2>If you break the terms</h2><p>We may hide something, or suspend an account. We'll say why if you ask, and you can <a href="/contact.html">complain</a>. You can leave whenever you like from Settings.</p>
<h2>If something goes wrong</h2><p>Campazz is free and comes as it is. As far as the law allows, we're not responsible for what members say or do, or for losses from using it. Nothing here takes away rights the law says you always have.</p>
<h2>Which law applies</h2><p>Indian law. If you live somewhere else, you keep the protection your local law gives you.</p>
<h2>Changes</h2><p>We change the date at the top. If a change matters, we'll tell you in the app before it starts. If you don't agree, you can delete your account.</p>''')
page("contact.html","Contact and complaints","How to reach the person who runs Campazz, and how quickly you will hear back.",f'''
<h2>Write to us</h2><p><a class="btn" href="{PF}#contact">Contact Tejith</a></p><p>That opens his own site, where you can write an email or copy his address. Put "Campazz" in the subject. You don't need an account.</p>
<h2>Complaints</h2><p><b>Grievance officer:</b> Chennuru Tejith, India. Use the button above.</p><ul><li>You'll hear that it arrived <b>within 24 hours</b>.</li><li>You'll get an answer <b>within 7 days</b>.</li><li>If you ask us to take something down because it breaks the rules or the law, we decide <b>within 36 hours</b>.</li></ul>
<p>Say what it is, where you saw it (a link or a screenshot helps) and why it's wrong. If a picture shows you in a private or sexual way, or someone is pretending to be you, say so first. Those go ahead of everything else.</p>
<h2>In the app</h2><p>The fastest way to report a member is the Report button next to what they wrote. See <a href="/safety.html">keeping people safe</a>.</p>
<h2>If you're not happy with the answer</h2><p>In India you can appeal to the government's <a href="https://gac.gov.in" rel="noopener">Grievance Appellate Committee</a> within 30 days. For your personal details, the <a href="/privacy.html">privacy page</a> says who to go to.</p>
<h2>In danger?</h2><p>Don't wait for us. Call 112 in India, or your local emergency number.</p>
<h2>Other things to write about</h2><ul><li><b>Your university isn't on the list.</b> Send its name and website.</li><li><b>A security problem.</b> See the <a href="/security.html">security page</a>.</li><li><b>Someone used your work without asking.</b> Send a link to yours and to theirs.</li></ul>''')
page("about.html","About","Why Campazz exists and who makes it.",f'''
<p>What you want to do next, someone has already done. They know what it cost, what went wrong and what they'd do differently. Most students never get to ask them.</p>
<p>Campazz helps you find that person and talk to them.</p>
<h2>How it works</h2><ol><li><b>Say what you want to do.</b> Study abroad, pass an exam, start something.</li><li><b>See who has done it,</b> and whether others who were there confirm it.</li><li><b>Ask them.</b> Send a note, take a time when they're free, or join the Friday Drop and be given one person a week.</li><li><b>Pass it on.</b> Add what you've done, and the next student finds you.</li></ol>
<h2>What we care about</h2><ul><li><b>Real people.</b> You need a university inbox to join, and there are no made-up profiles.</li><li><b>Honest labels.</b> If nobody has confirmed something, it says so.</li><li><b>A yes from both.</b> Nobody can message you until you accept.</li><li><b>No price.</b> It's free, with no adverts, and nobody may charge for advice here.</li></ul>
<h2>Who makes it</h2><p><a href="{PF}">Chennuru Tejith</a>, a student at O.P. Jindal Global University in India. Campazz is his own project. No university runs or endorses it.</p>
<p><a class="btn" href="/">Go to Campazz</a></p>''')
Q=lambda q,a:f"<details><summary>{q}</summary><p>{a}</p></details>"
page("help.html","Help","Answers about signing in, the Friday Drop, privacy and leaving.","<h2>Signing in</h2>"+Q("The code didn't arrive","Wait a minute, then look in junk. If your university uses Outlook, look in quarantine too. The subject is \"Your Campazz code\". Ask for a new code only once, because the newest one is the only one that works.")+Q("It says my university isn't on the list",'<a href="/contact.html">Tell us</a> its name and website, and we\'ll check it and add it.')+Q("I lost my phone, or used a shared computer","Sign in somewhere else, open Settings and press \"Sign out everywhere\".")+Q("Is there a password?","No. We email you a new code each time. Never give it to anyone.")
+"<h2>The Friday Drop</h2>"+Q("What is it?","Every Friday at 8 pm India time, everyone who is in gets one person who has done what they want to do. You both have until Sunday night to say yes. If you both do, a chat opens.")+Q("I didn't get anyone","Nobody fitted this week. It happens while Campazz is small. Say what you want to do in plain words, such as \"study in France\", and invite a senior who has done it.")+Q("Will they know I passed?","No. They only see that it didn't happen.")+Q("Why was mine paused?","You left two in a row without an answer. Open the Friday Drop and turn it back on.")
+"<h2>Talking to people</h2>"+Q("Someone asked me for money or a code","Don't send it. Open the menu in the chat, report the message and block them. If you lost money in India, call 1930 straight away.")+Q("How do I know someone really did it?","Their profile says whether people who were there at the same time confirmed it. If nobody has, it says that too.")+Q("How do I report or block someone?",'Open the menu next to their name or their post. They aren\'t told. More on <a href="/safety.html">keeping people safe</a>.')
+"<h2>Your account</h2>"+Q("Who can see my profile?",'Everyone on Campazz, or only your university. You choose in "Edit profile". The <a href="/privacy.html">privacy page</a> has the details.')+Q("How do I get a copy of my data?","Settings, then \"Download my data\".")+Q("How do I put it on my phone?","Open Campazz in your phone's browser and choose \"Add to Home Screen\" in its menu.")+Q("How do I leave?",'Settings, then "Delete my account". <a href="/delete.html">What gets deleted</a>.')
+'<h2>Still stuck?</h2><p><a href="/contact.html">Write to us</a>.</p>')
page("security.html","Security","How Campazz protects your account, and how to report a weakness.",f'''
<h2>How we protect you</h2><ul><li><b>No passwords.</b> You sign in with a code sent to your university inbox, so there is no password to steal.</li><li><b>The database checks every request.</b> Who may read or change something is decided there, not in the web page.</li><li><b>Encrypted on the way.</b> Every page and request uses HTTPS.</li><li><b>Only our own code runs.</b> The site tells your browser to refuse scripts from anywhere else we haven't named.</li><li><b>Photos lose their hidden details,</b> such as where they were taken, before they leave your device.</li><li><b>Limits</b> stop one account from flooding everybody.</li><li><b>Moderators see only what was reported.</b> We record which moderator decided.</li></ul>
<h2>What you can do</h2><ul><li>Never share your code. Nobody from Campazz will ask for it.</li><li>Check the address bar says <b>{A.split("//")[1]}</b>.</li><li>On a shared computer, sign out when you finish. If you forgot, use "Sign out everywhere" in Settings.</li></ul>
<h2>Found a weakness?</h2><p>Please <a href="{PF}#contact">tell Tejith</a> before anyone else, with "Campazz security" in the subject and the steps to repeat it. You'll hear back within 24 hours.</p><ul><li>Use only your own account to test.</li><li>Don't open, change or keep anyone else's details.</li><li>Don't slow the service down or send messages to members.</li><li>Give us time to fix it before you write about it.</li></ul><p>There's no payment for reports, but we'll thank you by name if you'd like that.</p>''')
wr("confirm.html",head("Did they work with you? Campazz","A student asked Campazz to check a job or internship with you.",'<meta name="robots" content="noindex" />\n<meta name="referrer" content="no-referrer" />\n')+'''<body>
<main class="page">
<a class="brand" href="/"><img src="/img/icon.svg" alt="" />Campazz</a>
<h1 tabindex="-1">One moment</h1>
<div id="ask" aria-live="polite"><noscript><p>This page needs JavaScript. Turn it on in your browser and open the link again.</p></noscript></div>
<p><a href="/privacy.html">Privacy</a></p>
</main>
<script src="/js/api.js"></script>
<script src="/js/confirm.js"></script>
</body>
</html>
''')
page("delete.html","Delete your account","How to delete your Campazz account, what goes, and what is kept.",f'''
<h2>In Campazz</h2><ol><li>Sign in and open <b>Settings</b>.</li><li>Scroll to <b>Delete account</b> and press <b>Delete my account</b>.</li><li>Confirm. It happens straight away and can't be undone.</li></ol>
<h2>Want a copy first?</h2><p>In <b>Settings</b>, press <b>Download my data</b> before you delete.</p>
<h2>If you can't sign in</h2><p><a href="{PF}#contact">Write to Tejith</a> from your university email address, or mention it, and ask for your account to be deleted. He'll reply to that address to check it's you.</p>
<h2>What is deleted</h2><p>Your profile, photo, posts, comments, confirmations, reality checks, daily lines, booked talks, Friday Drops, answers you gave, interview notes, team messages, requests and chats, including the chats as the other person sees them.</p>
<h2>What is kept</h2><p>If someone reported you, the reported words are kept for moderators. If your account was suspended, your email address is kept so it can't be used to join again. Copies in backups may take a little longer to go.</p>
<h2>Deleting only some of it</h2><p>You can delete any single post, comment, photo, answer or note yourself, without deleting your account.</p>''')
page("safety.html","Keeping people safe","How to report something, and how to stay safe when you talk or meet.",DR+f'''
<h2>Children</h2><p>Campazz is only for people aged 18 or over. We don't allow any sexual content involving children, any attempt to groom, exploit or endanger a child, or any link to such material. Anyone who posts or asks for it is removed, and it is reported to the authorities. In India that is the <a href="https://cybercrime.gov.in" rel="noopener">National Cyber Crime Reporting Portal</a>.</p>
<h2>How to report something</h2><p>Every profile, post, comment, chat, team message, answer and note has a Report button. The person isn't told it was you. You can block anyone, and then you no longer see each other.</p><p>For anything about a child's safety, or if you can't use the app, <a href="{PF}#contact">contact Tejith</a> and it goes ahead of everything else. If someone is in danger now, call 112 in India or your local emergency number first.</p>
<h2>When you talk or meet</h2><ul><li>Keep the first talk in Campazz or on a call. Share your phone number only if you want to.</li><li>If you meet, choose a public place on campus and tell a friend.</li><li>Never pay for an internship, a referral or advice. Report anyone who asks.</li><li>Never share a one-time code, a password or bank details. Nobody from Campazz will ask for them.</li><li>If you lost money to a scam in India, call 1930 straight away.</li></ul>''')
page("404.html","Page not found","That address doesn't lead anywhere.",'<p>That address doesn\'t lead anywhere.</p>\n<p><a class="btn" href="/">Go to Campazz</a></p>')
# icon: a compass whose ring is a C, open where the needle points
G='<path d="M37 13.700A19 19 0 1 0 49.700 39" stroke="#fff" stroke-width="7" stroke-linecap="round" fill="none"/><path d="M54 10 28.500 28.500l7 7z" fill="#ffc93c"/><path d="M22.500 41.500 28.500 28.500l7 7z" fill="#fff"/>'.replace("500","5").replace("700","7")
ic=lambda r,s=1:f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="{r}" fill="#0b5d4b"/><g transform="translate(32 32) scale({s}) translate(-32 -32)">{G}</g></svg>\n'
wr("img/icon.svg",ic(15)); # the .png icons were drawn from ic(0), and ic(0, .72) for the maskable one
wr("manifest.webmanifest",json.dumps({"name":"Campazz","short_name":"Campazz","description":D,"id":"/","start_url":"/","scope":"/","display":"standalone","lang":"en","dir":"ltr","background_color":"#f1f4f3","theme_color":"#0b5d4b","categories":["social","education"],"icons":[{"src":"/img/icon-192.png","sizes":"192x192","type":"image/png"},{"src":"/img/icon-512.png","sizes":"512x512","type":"image/png"},{"src":"/img/icon-mask.png","sizes":"512x512","type":"image/png","purpose":"maskable"}]},indent=2)+"\n")
wr("robots.txt",f"User-agent: *\nAllow: /\n\nSitemap: {A}/sitemap.xml\n")
wr("sitemap.xml",'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+"".join(f"  <url><loc>{A}/{f}</loc></url>\n" for f in [""]+[f for f,_ in SITE])+"</urlset>\n")
os.makedirs(".well-known",exist_ok=True); wr(".well-known/security.txt",f"Contact: {PF}#contact\nExpires: 2027-12-01T00:00:00Z\nPreferred-Languages: en\nCanonical: {A}/.well-known/security.txt\nPolicy: {A}/security.html\n")
h=lambda k,v:{"key":k,"value":v}; S="https://ykvkrnykllnjumqtkksq.supabase.co"; C="https://challenges.cloudflare.com"
json.dump({"framework":None,"buildCommand":"","installCommand":"","outputDirectory":".",
"redirects":[*[{"source":"/(.*)","has":[{"type":"host","value":h}],"destination":A+"/$1","permanent":False} for h in OLD],{"source":"/beta.html","destination":"/","permanent":False},{"source":"/beta","destination":"/","permanent":False}],
"headers":[{"source":"/(.*)","headers":[h("Content-Security-Policy",f"default-src 'self'; script-src 'self' {C}; style-src 'self'; font-src 'self'; img-src 'self' data: blob: {S}; connect-src 'self' {S}; frame-src {C}; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; upgrade-insecure-requests"),h("X-Frame-Options","DENY"),h("X-Content-Type-Options","nosniff"),h("Referrer-Policy","strict-origin-when-cross-origin"),h("Permissions-Policy","camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), hid=(), midi=(), magnetometer=(), gyroscope=(), accelerometer=(), display-capture=(), browsing-topics=()"),h("Strict-Transport-Security","max-age=31536000; includeSubDomains"),h("Cross-Origin-Opener-Policy","same-origin"),h("Cross-Origin-Resource-Policy","same-origin"),h("X-Permitted-Cross-Domain-Policies","none"),h("Origin-Agent-Cluster","?1")]},{"source":"/img/(.*)","headers":[h("Cross-Origin-Resource-Policy","cross-origin")]},{"source":"/confirm.html","headers":[h("X-Robots-Tag","noindex, nofollow"),h("Cache-Control","no-store")]},{"source":"/fonts/(.*)","headers":[h("Cache-Control","public, max-age=31536000, immutable")]}]},open("vercel.json","w"),indent=2)
