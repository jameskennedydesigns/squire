# Generates assets/v2/js/fields.js: every editable piece of the site, grouped by
# scene. The site reads it for defaults and the Site Editor (tools/editor/build.py)
# reads the same list for its form and canvas.
#
#   python3 tools/editor/fields.py && python3 tools/editor/build.py
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
F = []
def f(scene, section, key, label, default='', type='text', hint=None):
    e = {'scene': scene, 'section': section, 'key': key, 'label': label, 'default': default, 'type': type}
    if hint: e['hint'] = hint
    F.append(e)

S = 'Hero'
f(S, 'Contact button', 'scenes.header.contact', 'Button label (top right)', 'Contact', hint='The button also opens with ⌘K or Ctrl+K and scrolls to the message phone.')
f(S, 'Headline, left', 'scenes.hero.line1', 'Line 1', 'Design')
f(S, 'Headline, left', 'scenes.hero.line2', 'Line 2', 'Engineer')
f(S, 'Headline, right', 'scenes.hero.line3', 'Line 1', 'make your')
f(S, 'Headline, right', 'scenes.hero.line4', 'Line 2, before the brackets', 'ideas')
f(S, 'Headline, right', 'scenes.hero.word', 'Word in the brackets (scrolls)', 'real')
f(S, 'Small copy', 'scenes.hero.text1', 'Paragraph 1', '{name} is a design engineer turning early ideas into brands, products and stories that ship', 'longtext', hint='{name} comes from Site settings')
f(S, 'Small copy', 'scenes.hero.text2', 'Paragraph 2', 'Strategy, identity, product and code. One partner from first sketch to launch', 'longtext')
f(S, 'Small copy', 'scenes.hero.text3', 'Paragraph 3', 'Taking on new projects')

S = 'Startups'
f(S, 'Headline', 'scenes.startups.title', 'Headline (one line per row)', 'Built for\nwhat comes\nnext', 'longtext')
f(S, 'Copy', 'scenes.startups.p1', 'Paragraph 1', 'I help emerging technologies and early-stage startups hit fundraising goals, build compelling products and craft strong identities.', 'longtext')
f(S, 'Copy', 'scenes.startups.p2', 'Paragraph 2', 'Decks that close rounds. Products people come back to. Brands that look ready before you are.', 'longtext')

S = 'Projects list'
f(S, 'List', 'scenes.list.open', 'Label on the active project', 'Open project', hint='The list shows your projects (up to 7, in the order set under Work & projects). Each name opens its page.')

S = 'Brands line'
f(S, 'Line', 'scenes.brands.before', 'Before the brackets', 'For brands who')
f(S, 'Line', 'scenes.brands.word', 'In the brackets', 'don’t')
f(S, 'Line', 'scenes.brands.after', 'After the brackets', 'settle for small')

S = 'Numbers'
f(S, 'Line', 'scenes.numbers.left', 'Left group (one line per row)', 'Over 10+ years\nexperience\nover 25+ projects,', 'longtext', hint='An arrow is added before the first row.')
f(S, 'Line', 'scenes.numbers.right', 'Right group (one line per row)', '$50M\nraised', 'longtext')

S = 'Explore work'
f(S, 'Title', 'scenes.explore.title', 'Title (one line per row)', 'Explore\nwork', 'longtext', hint='The gallery is made from every project’s cover and gallery images. Click a tile to open its project.')
f(S, 'Title', 'scenes.explore.hint', 'Small label (bottom left)', 'Click any piece to open the project')
f(S, 'Title', 'scenes.explore.next', 'Next button (bottom centre)', 'Next', hint='The gallery holds until this is pressed, or ⌘C / Ctrl+C; then the page glides on to the message phone.')

S = 'Message'
f(S, 'Headline', 'scenes.message.title1', 'Line 1', 'Send me a')
f(S, 'Headline', 'scenes.message.title2', 'Line 2 (after the arrow)', 'message')
f(S, 'Phone', 'scenes.message.name', 'Name at the top of the chat', '{name}')
f(S, 'Phone', 'scenes.message.avatar', 'Photo at the top of the chat', 'assets/img/home-about-single-person-img1.jpg', 'image')
f(S, 'Phone', 'scenes.message.placeholder', 'Typing field placeholder', 'iMessage')
f(S, 'Phone', 'scenes.message.prompt1', 'Under the phone, step 1', 'Type your email')
f(S, 'Phone', 'scenes.message.prompt2', 'Under the phone, step 2', 'How can I help?')
f(S, 'Phone', 'scenes.message.prompt3', 'Under the phone, after sending', 'Message sent')
f(S, 'Phone', 'scenes.message.reply', 'Automatic reply', 'Looking forward to chatting with you!')
f(S, 'Phone', 'scenes.message.bademail', 'When the email looks wrong', 'That email doesn’t look right. Try again?')
f(S, 'Phone', 'scenes.message.subject', 'Email subject', 'New message from your site')
f(S, 'Footer', 'scenes.message.top', 'Back to top button', 'Back to top')
f(S, 'Footer', 'scenes.message.copyright', 'Copyright line', '© {year} {brand}', hint='{year} is the current year')

S = 'Project pages'
for k, v, l in [('back', 'Back to work', 'Floating back button'), ('challenge', 'The challenge', 'Heading on the challenge panel'),
                ('system', 'One system, every surface', 'Heading on the second panel'), ('approach', 'Approach', 'Approach label'),
                ('outcome', 'Outcome', 'Outcome label (when there is no results intro)'), ('year', 'Year', 'Year label'),
                ('services', 'Services', 'Services label'), ('studio', 'Studio', 'Studio label'), ('project', 'Project', 'Project label (footer)'),
                ('next', 'Next', 'Next project label'), ('return', 'Back to all work', 'Return link (footer)'),
                ('live', 'Visit the live site', 'Live site link'), ('source', 'Also on Uncharted', 'Full case study link'),
                ('view', 'View project', 'Label that follows the pointer over the next project'), ('about', 'Description', 'Label above the project summary'),
                ('credits', 'Credits', 'Credits heading')]:
    f(S, 'Labels', f'scenes.case.{k}', l, v)

js = '// Every editable piece of the site, grouped by scene. Generated by\n// tools/editor/fields.py; the Site Editor (tools/editor/build.py) reads this same list.\nexport const FIELDS = /*FIELDS*/' + json.dumps(F, ensure_ascii=False, indent=0) + '/*END*/;\n'
open(os.path.join(ROOT, 'assets/v2/js/fields.js'), 'w', encoding='utf-8').write(js)
print(len(F), 'fields')
