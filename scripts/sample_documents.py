"""Writes a Scanly backup full of made-up documents, for the README screenshots (needs Pillow).

Usage: sample_documents.py <backup.zip>
"""
import datetime as dt
import io
import json
import os
import sys
import time
import uuid
import zipfile

from PIL import Image, ImageDraw, ImageFont

FONTS = '/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf'
W, H = 1080, 1350
INK, SOFT, LINE = '#1f2328', '#6b7280', '#d8dce2'
DAY = 86_400_000
NOW = int(time.time() * 1000)
TODAY = dt.date.today()


def font(size, bold=False):
    path = FONTS % ('-Bold' if bold else '')
    return ImageFont.truetype(path, size) if os.path.exists(path) else ImageFont.load_default(size)


def day(offset):
    return TODAY + dt.timedelta(days=offset)


def nice(date):
    return date.strftime('%d %b %Y')


def page(title, subtitle, rows, color, total=None, footer=None, card=False):
    """One page: a coloured header, label and value rows, then the total."""
    img = Image.new('RGB', (W, H), '#fdfdfb')
    d = ImageDraw.Draw(img)
    if card:
        d.rounded_rectangle((60, 300, W - 60, 1000), 48, fill='#eef4f1', outline=color, width=5)
        d.rounded_rectangle((60, 300, W - 60, 430), 48, fill=color)
        d.rectangle((60, 380, W - 60, 430), fill=color)
        d.text((110, 332), title, font=font(52, True), fill='white')
        d.rounded_rectangle((110, 490, 390, 850), 24, fill='#cfdcd5')
        d.ellipse((190, 550, 310, 670), fill='#93aa9e')
        d.pieslice((140, 690, 360, 1010), 180, 360, fill='#93aa9e')
        y = 490
        for label, value in rows:
            d.text((440, y), label, font=font(28), fill=SOFT)
            d.text((440, y + 34), value, font=font(40, True), fill=INK)
            y += 105
        d.text((110, 900), footer or '', font=font(30), fill=SOFT)
        return img
    d.rectangle((0, 0, W, 230), fill=color)
    d.text((80, 62), title, font=font(62, True), fill='white')
    d.text((80, 146), subtitle, font=font(36), fill='white')
    y = 300
    for label, value in rows:
        d.text((80, y), label, font=font(38), fill=SOFT if value else INK)
        if value:
            f = font(38, True)
            d.text((W - 80 - d.textlength(value, font=f), y), value, font=f, fill=INK)
        y += 84
        d.line((80, y - 18, W - 80, y - 18), fill=LINE, width=2)
    if total:
        d.rounded_rectangle((60, y + 14, W - 60, y + 144), 24, fill='#f1f3f5')
        d.text((100, y + 50), total[0], font=font(44, True), fill=INK)
        f = font(50, True)
        d.text((W - 100 - d.textlength(total[1], font=f), y + 46), total[1], font=f, fill=color)
        y += 160
    if footer:
        d.text((80, H - 110), footer, font=font(32), fill=SOFT)
    return img


def jpeg(img, quality=88):
    out = io.BytesIO()
    img.save(out, 'JPEG', quality=quality)
    return out.getvalue()


DOCS = []


def doc(title, kind, age, img, text, amount=None, dates=(), pinned=False, notes=''):
    doc_id = str(uuid.uuid4())
    thumb = img.copy()
    thumb.thumbnail((420, 420))
    at = NOW - int(age * DAY)
    DOCS.append((dict(
        id=doc_id, title=title, type=kind, notes=notes, text=text, amount=amount, currency='PKR' if amount else None,
        createdAt=at, updatedAt=at, pinned=pinned,
        pages=[dict(name=f'{doc_id}/page-1.jpg', thumb=f'{doc_id}/page-1.thumb.jpg')],
        dates=[dict(id=str(uuid.uuid4()), kind=k, iso=d.isoformat(), label='', remind=r) for k, d, r in dates],
    ), jpeg(img), jpeg(thumb, 80)))


def plain(title, subtitle, rows, total=None):
    lines = [title, subtitle] + [f'{a}  {b}'.strip() for a, b in rows]
    return '\n'.join(lines + ([f'{total[0]} {total[1]}'] if total else []))


def build(title, kind, age, head, sub, rows, color, total=None, amount=None, footer=None, card=False, **more):
    doc(title, kind, age, page(head, sub, rows, color, total, footer, card), plain(head, sub, rows, total), amount, **more)


due, expiry, warranty = day(4), day(52), day(364 + 120)
build('Driving Licence', 'id', 21, 'DRIVING LICENCE', 'Sample', [('Name', 'SAMPLE HOLDER'), ('Licence no.', 'LH-00-0000'), ('Issued', nice(day(-1774))), ('Valid until', nice(expiry))],
      '#2f6f57', footer='Sample card, not a real document', card=True, dates=[('issued', day(-1774), False), ('expiry', expiry, True)], pinned=True)
build('Northside Electric', 'bill', 0.1, 'NORTHSIDE ELECTRIC', 'Electricity bill', [('Consumer no.', '00 0000 000'), ('Billing month', TODAY.strftime('%b %Y')), ('Units used', '214 kWh'), ('Bill date', nice(day(-6))), ('Due date', nice(due))],
      '#b45309', ('Amount payable', 'Rs 6,480'), 6480, footer='Pay before the due date to avoid a late charge', dates=[('issued', day(-6), False), ('due', due, True)])
build('Home Appliance Centre', 'warranty', 2, 'HOME APPLIANCE CENTRE', 'Warranty card', [('Product', 'Washing machine 8 kg'), ('Model no.', 'WM-800'), ('Serial no.', 'SN 000 123'), ('Purchase date', nice(day(-246))), ('Warranty', '2 years')],
      '#1d4ed8', footer='Keep this card with your receipt', dates=[('issued', day(-246), False), ('warranty', warranty, True)])
build('Corner Market', 'receipt', 1, 'CORNER MARKET', 'Receipt #2214', [('Rice 5 kg', '1,950'), ('Cooking oil 3 L', '1,640'), ('Tea 450 g', '890'), ('Milk x 4', '1,120'), ('Dish soap', '330')],
      '#0f766e', ('Total', 'Rs 5,930'), 5930, footer='Thank you for shopping with us', dates=[('issued', day(-1), False)])
build('City Clinic', 'prescription', 5, 'CITY CLINIC', 'Prescription', [('Tab. A 500 mg', 'twice daily'), ('Syrup B 10 ml', 'at night'), ('Vitamin D', 'once a week'), ('Next visit', nice(day(12)))],
      '#7c3aed', footer='Take medicine only as directed', dates=[('other', day(12), False)])
build('Studio Desk', 'invoice', 9, 'STUDIO DESK', 'Invoice 1043', [('Standing desk', '42,000'), ('Delivery', '1,500'), ('Invoice date', nice(day(-9))), ('Payment due', nice(day(19)))],
      '#334155', ('Grand total', 'Rs 43,500'), 43500, dates=[('issued', day(-9), False), ('due', day(19), True)])
for i, (age, amount) in enumerate([(33, 21400), (41, 8900), (64, 34800), (97, 18250), (101, 9600), (128, 40100), (158, 26700)]):
    build(['Fuel Stop', 'Book Corner', 'Water Board', 'Green Pharmacy', 'Net Fibre', 'Kids School', 'Gas Supply'][i], ['receipt', 'receipt', 'bill', 'receipt', 'bill', 'invoice', 'bill'][i], age,
          ['FUEL STOP', 'BOOK CORNER', 'WATER BOARD', 'GREEN PHARMACY', 'NET FIBRE', 'KIDS SCHOOL', 'GAS SUPPLY'][i], 'Paid', [('Date', nice(day(-age))), ('Paid by', 'Cash')],
          ['#be123c', '#4d7c0f', '#0369a1', '#15803d', '#6d28d9', '#a16207', '#c2410c'][i], ('Total', f'Rs {amount:,}'), amount)

data = dict(format='scanly-backup', version=1, exportedAt=NOW, appVersion='1.7.1', settings=dict(leadDays=7, sort='newest', reminderAt=dict(hour=9, minute=0)), documents=[d for d, _, _ in DOCS])
with zipfile.ZipFile(sys.argv[1], 'w') as z:
    z.writestr('backup.json', json.dumps(dict(format='scanly-backup', version=1, createdAt=NOW, encrypted=False)))
    z.writestr('data.json', json.dumps(data))
    for d, full, small in DOCS:
        z.writestr('pages/' + d['pages'][0]['name'], full)
        z.writestr('pages/' + d['pages'][0]['thumb'], small)
# The screenshot script opens this document.
print(DOCS[1][0]['id'])
