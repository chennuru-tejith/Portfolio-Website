# Every MBA college the answers name, with the names and short forms they use. Order matters: longer names are matched and removed first.
# A pattern that ends in @ is followed by a campus that belongs to another entry, so it must not match there.
import re
IIM = {'Ahmedabad':r'Ahmedabad|Ahemdabad','Bangalore':r'Bangalore|Bengaluru','Calcutta':r'Calcutta|Kolkata','Lucknow':'Lucknow','Kozhikode':'Kozhikode|Calicut','Indore':'Indore','Mumbai':'Mumbai','Shillong':'Shillong','Rohtak':'Rohtak','Raipur':'Raipur','Ranchi':'Ranchi','Trichy':r'Trichy|Tiruchirappalli|Tiruchirapalli','Udaipur':'Udaipur','Kashipur':'Kashipur','Nagpur':'Nagpur','Amritsar':'Amritsar','Bodh Gaya':r'Bodh ?[Gg]aya','Sambalpur':'Sambalpur','Sirmaur':'Sirmaur','Visakhapatnam':r'Visakhapatnam|Vizag','Jammu':'Jammu'}
LET = dict(A='Ahmedabad',B='Bangalore',C='Calcutta',L='Lucknow',K='Kozhikode',I='Indore',M='Mumbai',S='Shillong')
IIT = {'Bombay':'Bombay|Mumbai','Delhi':'Delhi','Kharagpur':'Kharagpur|KGP','Madras':'Madras|Chennai','Kanpur':'Kanpur','Roorkee':'Roorkee','Dhanbad':'Dhanbad|ISM Dhanbad','BHU':r'BHU|Varanasi|\(BHU\)','Guwahati':'Guwahati','Jodhpur':'Jodhpur','Hyderabad':'Hyderabad','Patna':'Patna','Mandi':'Mandi'}
IITD = {'Bombay':'IIT Bombay (SJMSOM)','Delhi':'IIT Delhi (DMS)','Kharagpur':'IIT Kharagpur (VGSoM)','Madras':'IIT Madras (DoMS)','Roorkee':'IIT Roorkee (DoMS)','Kanpur':'IIT Kanpur (DoMS)','Dhanbad':'IIT (ISM) Dhanbad','BHU':'IIT (BHU) Varanasi'}
N = [
 ('ISB Hyderabad and Mohali', r"\bISB\b|Indian School of Business"),
 ('XLRI Delhi-NCR', r"XLRI,? \(?Delhi[- ]NCR"),
 ('XLRI Jamshedpur', r"\bXLRI\b|Xavier School of Management"),
 ('SPJIMR Mumbai', r"\bSPJIMR\b|S\.? ?P\.? ?Jain Institute|\bSP Jain\b"),
 ('FMS Delhi', r"\bFMS\b|Faculty of Management Studies"),
 ('MDI Gurgaon', r"\bMDI\b|Management Development Institute"),
 ('SIBM Bengaluru', r"SIBM,? \(?(?:Bengaluru|Bangalore)"), ('SIBM Hyderabad', r"SIBM Hyderabad"),
 ('SIBM Pune', r"\bSIBM\b|Symbiosis Institute of Business Management|\bSymbiosis Pune"),
 ('SCMHRD Pune', r"\bSCMHRD\b|Symbiosis Centre for Management"), ('SIIB Pune', r"\bSIIB\b"),
 ('NMIMS Bengaluru', r"NMIMS (?:Bangalore|Bengaluru)"), ('NMIMS Mumbai', r"\bNMIMS\b|Narsee Monjee"),
 ('JBIMS Mumbai', r"\bJBIMS\b|Jamnalal Bajaj"),
 ('SIMSREE Mumbai', r"\bSIMSREE\b|Sydenham"),
 ('TISS Mumbai', r"\bTISS\b|Tata Institute of Social Sciences"),
 ('IIFT Delhi', r"\bIIFT\b|Indian Institute of Foreign Trade"),
 ('IMT Hyderabad', r"IMT Hyderabad"), ('IMT Nagpur', r"IMT Nagpur"), ('IMT Ghaziabad', r"\bIMT\b|Institute of Management Technology"),
 ('IMI Kolkata', r"IMI Kolkata"), ('IMI Bhubaneswar', r"IMI Bhubaneswar"), ('IMI New Delhi', r"\bIMI\b|International Management Institute"),
 ('MICA Ahmedabad', r"\bMICA\b|Mudra Institute"),
 ('TAPMI Manipal', r"\bTAPMI\b|T\.? ?A\.? ?Pai"),
 ('Goa Institute of Management', r"\bGIM\b|Goa Institute of Management"),
 ('Great Lakes', r"Great Lakes|\bGLIM\b"),
 ('XIM University, Bhubaneswar', r"\bXIMB?\b|\bXUB\b|Xavier (?:Institute of Management|University)"),
 ('XISS Ranchi', r"\bXISS\b"),
 ('FORE School, Delhi', r"\bFORE\b|FORE School"),
 ('KJ Somaiya, Mumbai', r"K\.? ?J\.? ?Somaiya|\bSomaiya\b"),
 ('Welingkar, Mumbai', r"We(?:l)?lingkar|\bWeSchool\b"),
 ('LBSIM Delhi', r"\bLBSIM\b|Lal Bahadur Shastri"), ('BIMTECH', r"\bBIMTECH\b|Birla Institute of Management"),
 ('LIBA Chennai', r"\bLIBA\b|Loyola Institute"), ('IRMA Anand', r"\bIRMA\b|Institute of Rural Management"),
 ('PUMBA Pune', r"\bPUMBA\b|Savitribai Phule"),
 ('DFS, Delhi University', r"\bDFS\b|Department of Financial Studies"),
 ('DBE, Delhi University', r"\bDBE\b|Department of Business Economics"),
 ('Delhi School of Economics', r"\bDSE\b|Delhi School of Economics"),
 ('UBS, Panjab University', r"\bUBS,? \(?(?:Chandigarh|Panjab)|University Business School|Panjab University|\bUBS\b(?= ₹)"),
 ('Jamia Millia Islamia', r"\bJMI\b|Jamia"), ('BHU, Varanasi', r"\bIM[- ]?BHU\b|\bBHU\b|Banaras Hindu"),
 ('Delhi Technological University', r"\bDTU\b|Delhi Technological"), ('Christ University', r"Christ University"), ('Nirma University', r"\bNirma\b"),
 ('O.P. Jindal Global University', r"\bO\.? ?P\.? ?Jindal|Jindal Global|\bJGBS\b"),
 ('Amity University', r"\bAmity\b"), ('Birla Global University', r"Birla Global"), ('BML Munjal University', r"BML Munjal"),
 ('SOIL Gurgaon', r"\bSOIL\b"), ('Regenesys, Mumbai', r"Regenesys"), ('Woxsen University', r"Woxsen"), ('Chandigarh University', r"Chandigarh University"),
 ('Jaipuria Institute', r"Jaipuria"), ('KIIT, Bhubaneswar', r"\bKIIT\b"), ('N. L. Dalmia, Mumbai', r"Dalmia"), ('IFMR, Krea University', r"\bIFMR\b|Krea University"),
 ('IBS Hyderabad', r"\bIBS\b|ICFAI"), ('NIBM Pune', r"\bNIBM\b"), ('BITSoM, Mumbai', r"\bBITSo[mM]\b"), ('EDII Ahmedabad', r"\bEDII?\b|Entrepreneurship Development Institute"),
 ('Sri Sathya Sai Institute, Anantapur', r"\bSSSIHL\b|Sri Sathya Sai"), ('MANAGE Hyderabad', r"\bMANAGE\b"), ('NALSAR, Hyderabad', r"\bNALSAR\b"), ('Government Arts College, Salem', r"Government Arts College, Salem"), ('Government Arts College for Women, Madurai', r"SMGACW"),
 ('PSG Tech, Coimbatore', r"\bPSG\b"),
 ("Masters' Union, Gurgaon", r"Masters.? ?Union"),
]
def norm(t): return re.sub(r'\s+', ' ', re.sub('[\u2010-\u2012\u2011]', '-', re.sub(r'[*_#`\u200b]', '', t)))
CITY = '|'.join(f'(?:{v})' for v in IIM.values()); ICITY = '|'.join(f'(?:{v})' for v in IIT.values())
SEP = r'(?:\s*(?:,|/|&|\band\b|\bor\b|,\s*and\b|,\s*or\b|\+|–)\s*)'
def pick(cities, s, pos, out, fmt):
    for k, v in cities.items():
        for m in re.finditer(rf'(?:{v})', s): out.setdefault(fmt(k), pos + m.start())
def names(text):
    """returns {college: first position in the text} and the text with the matched names blanked out"""
    t = norm(text); out = {}
    def cut(rx, f):
        nonlocal t
        def g(m): f(m); return ' ' * 0 + '•' * len(m[0])
        t = re.sub(rx, g, t)
    cut(r'\bNIT[- ](?:Trichy|Tiruchirappalli)', lambda m: out.setdefault('NIT Trichy', m.start())); cut(r'\bNIT[- ](?:Calicut|Kozhikode)', lambda m: out.setdefault('NIT Calicut', m.start()))
    cut(r'\bXLRI,? \(?Jamshedpur ?(?:/|&|and|,) ?(?:XLRI )?Delhi[- ]NCR', lambda m: (out.setdefault('XLRI Jamshedpur', m.start()), out.setdefault('XLRI Delhi-NCR', m.start())))
    cut(rf'Indian Institutes? of Management,? \(?(?:IIM[A-Z]?\)?,? )?(?:{CITY})', lambda m: pick(IIM, m[0], m.start(), out, lambda k: 'IIM ' + k))
    cut(rf'\bIIMs?[ -]*(?:\((?:such as|like|especially|e\.g\.,?|Flagship|which)? ?)?(?:{CITY})(?:{SEP}(?:{CITY})(?!\s*(?:for|campus|Business)))*', lambda m: pick(IIM, m[0], m.start(), out, lambda k: 'IIM ' + k))
    def letters(m):
        for c in re.findall(r'\b[ABCLKIMS]\b', m[1]): out.setdefault('IIM ' + LET[c], m.start())
        for c in re.findall(r'\bMumbai\b', m[0]): out.setdefault('IIM Mumbai', m.start())
    cut(r'\bIIMs?[ -]*\(?((?:[ABCLKIMS]\b)(?:\s*[/,&]\s*(?:and )?[ABCLKIMS]\b)*)(?:\s*/\s*Mumbai)?', letters)
    cut(r'\bIIM-ABC\b', lambda m: [out.setdefault('IIM ' + LET[c], m.start()) for c in 'ABC'])
    cut(r'\bIIM([ABCLKI])\b(?! (?:Ventures|LIVE))', lambda m: out.setdefault('IIM ' + LET[m[1]], m.start()))
    cut(r'\bNITIE\b', lambda m: out.setdefault('IIM Mumbai', m.start()))
    cut(rf'\bIITs?[ -]*\(?(?:such as |like |ISM\)? ?)?\(?(?:{ICITY})\)?(?:{SEP}(?:IIT )?(?:{ICITY}))*', lambda m: pick(IIT, m[0], m.start(), out, lambda k: IITD.get(k, 'IIT ' + k)))
    for a, k in (('SJMS[Oo]M|Shailesh J', 'Bombay'), ('VGS[Oo]M|Vinod Gupta', 'Kharagpur')): cut(rf'\b(?:{a})\b', lambda m, k=k: out.setdefault(IITD[k], m.start()))
    for name, rx in N: cut(rx, lambda m, n=name: out.setdefault(n, m.start()))
    return out, t
