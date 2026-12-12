/* Consent form v1.0 in the languages speakers can choose.
   English is the source text. The other languages are DRAFT translations: they must be checked by a
   native-speaking translator and a lawyer before real use. {min} is the minimum withdrawal in ETB. */
window.CONSENT = {
  'English': {
    name: 'English',
    title: 'Consent to record and license my voice conversations',
    points: [
      ['What we record.', 'In a call, each phone records its own speaker on a separate track. We also keep your profile details: age range, gender, language, dialect, region and the topics you chose.'],
      ['What we do with it.', 'If you and the other speaker both approve a call, we may license the recording and your profile details to companies that build AI, such as speech recognition and voice assistants.'],
      ['What we never share.', 'Your name, phone number, contacts and the "about me" text are never sent to buyers. Names and numbers spoken in a call are removed before sharing.'],
      ['What buyers may not do.', 'Buyers agree not to try to identify you and not to copy your voice to make a synthetic version of you.'],
      ['Payment.', 'You and the other speaker share 50/50 what a buyer pays for a call. You are paid only when a call is accepted and licensed; not every call is. You can withdraw to telebirr from ETB {min}.'],
      ['Your choice on every call.', 'After each call you decide. If you or the other speaker decline, the recording is deleted.'],
      ['Changing your mind.', 'You may withdraw approval before a call is licensed. Once licensed, it cannot be taken back from that buyer, but it will not be licensed again.'],
      ['Your rights.', 'You may ask to see, correct or delete your data at any time.'],
      ['Who can join.', 'You must be 18 or older and must not record anyone who has not agreed to these terms.']
    ],
    checks: [
      'I am 18 years of age or older.',
      'I have read and understood this form.',
      'I agree that my approved calls and profile details may be licensed to AI companies as described.',
      'I understand I am paid only for calls that are accepted and licensed.',
      'I understand that once a call is licensed, it cannot be taken back from that buyer.'
    ],
    agree: 'Agree and create account',
    note: 'Test build: this form is a draft and is being reviewed by a lawyer.'
  },
  'Amharic': {
    name: 'አማርኛ',
    title: 'የድምፅ ውይይቶቼን ለመቅዳትና በፈቃድ ለመስጠት የሚደረግ ስምምነት',
    points: [
      ['ምን እንቀዳለን።', 'በጥሪ ወቅት እያንዳንዱ ስልክ የራሱን ተናጋሪ ብቻ በተለየ ትራክ ይቀዳል። እንዲሁም የመገለጫ መረጃዎን እንይዛለን፤ የዕድሜ ክልል፣ ጾታ፣ ቋንቋ፣ ዘዬ፣ ክልልና የመረጧቸውን ርዕሶች።'],
      ['ምን እናደርግበታለን።', 'እርስዎና ሌላኛው ተናጋሪ ሁለታችሁም ጥሪውን ካጸደቃችሁ፣ ቅጂውንና የመገለጫ መረጃዎን የሰው ሰራሽ አስተውሎት (AI) ለሚገነቡ ኩባንያዎች፣ ለምሳሌ ለንግግር ማወቂያና ለድምፅ ረዳቶች፣ በፈቃድ ልንሰጥ እንችላለን።'],
      ['ፈጽሞ የማናጋራው።', 'ስምዎ፣ ስልክ ቁጥርዎ፣ እውቂያዎችዎና «ስለ እኔ» ጽሑፍዎ ለገዢዎች አይላኩም። በጥሪው ውስጥ የተጠሩ ስሞችና ቁጥሮች ከማጋራታችን በፊት ይወገዳሉ።'],
      ['ገዢዎች የማይፈቀድላቸው።', 'ገዢዎች እርስዎን ለመለየት ላለመሞከርና ድምፅዎን ቀድተው የእርስዎን ሰው ሰራሽ ድምፅ ላለመሥራት ይስማማሉ።'],
      ['ክፍያ።', 'ገዢ ለአንድ ጥሪ የሚከፍለውን እርስዎና ሌላኛው ተናጋሪ 50/50 ትካፈላላችሁ። ክፍያ የሚፈጸመው ጥሪው ተቀባይነት አግኝቶ ፈቃድ ሲሰጠው ብቻ ነው፤ ሁሉም ጥሪዎች ፈቃድ አያገኙም። ከብር {min} ጀምሮ ወደ ቴሌብር ማውጣት ይችላሉ።'],
      ['በእያንዳንዱ ጥሪ የእርስዎ ምርጫ።', 'ከእያንዳንዱ ጥሪ በኋላ እርስዎ ይወስናሉ። እርስዎ ወይም ሌላኛው ተናጋሪ ካልተስማማችሁ ቅጂው ይሰረዛል።'],
      ['ሐሳብዎን መቀየር።', 'ጥሪው ፈቃድ ከማግኘቱ በፊት ያጸደቁትን መሰረዝ ይችላሉ። ፈቃድ ከተሰጠ በኋላ ከዚያ ገዢ መመለስ አይቻልም፤ ነገር ግን ዳግመኛ ፈቃድ አይሰጠውም።'],
      ['መብቶችዎ።', 'መረጃዎን ለማየት፣ ለማስተካከል ወይም ለማስሰረዝ በማንኛውም ጊዜ መጠየቅ ይችላሉ።'],
      ['ማን መቀላቀል ይችላል።', 'ዕድሜዎ 18 ወይም ከዚያ በላይ መሆን አለበት፤ በእነዚህ ውሎች ያልተስማማ ሰውን መቅዳት የለብዎትም።']
    ],
    checks: [
      'ዕድሜዬ 18 ወይም ከዚያ በላይ ነው።',
      'ይህን ቅጽ አንብቤ ተረድቻለሁ።',
      'የጸደቁ ጥሪዎቼና የመገለጫ መረጃዬ ከላይ እንደተገለጸው ለAI ኩባንያዎች በፈቃድ እንዲሰጡ እስማማለሁ።',
      'ክፍያ የሚፈጸምልኝ ተቀባይነት አግኝተው ፈቃድ ለተሰጣቸው ጥሪዎች ብቻ እንደሆነ ተረድቻለሁ።',
      'ጥሪ ፈቃድ ከተሰጠው በኋላ ከዚያ ገዢ መመለስ እንደማይቻል ተረድቻለሁ።'
    ],
    agree: 'እስማማለሁ፤ መለያ ፍጠር',
    note: 'የሙከራ ስሪት፦ ይህ ትርጉም ረቂቅ ነው፤ በተርጓሚና በሕግ ባለሙያ እየተገመገመ ነው።'
  },
  'Afaan Oromo': {
    name: 'Afaan Oromoo',
    title: 'Waliigaltee haasawa sagalee koo waraabuu fi hayyamaan kennuuf',
    points: [
      ['Maal waraabna.', 'Yeroo bilbilaa, bilbilli tokkoon tokkoon isaa dubbataa ofii isaa qofa sararaa adda ta\'een waraaba. Akkasumas odeeffannoo piroofaayilii keessanii ni qabanna: umurii, saala, afaan, loqoda, naannoo fi mata-dureewwan filattan.'],
      ['Maal itti hojjenna.', 'Isinii fi dubbataan inni kaan lamaan keessan bilbilicha yoo raggaasistan, waraabbii fi odeeffannoo piroofaayilii keessanii dhaabbilee AI ijaaraniif, kanneen akka beekumsa dubbii fi gargaartota sagaleetiif, hayyamaan kennuu dandeenya.'],
      ['Kan gonkumaa hin qoodne.', 'Maqaan, lakkoofsi bilbilaa, namoonni quunnamtii keessanii fi barreeffamni "waa\'ee koo" bittootaaf hin ergaman. Maqaaleen fi lakkoofsonni bilbilicha keessatti dubbataman osoo hin qoodamin dura ni haqamu.'],
      ['Kan bittoonni gochuu hin dandeenye.', 'Bittoonni isin adda baasuuf yaaluu dhiisuu fi sagalee keessan fakkeessanii sagalee namtolchee uumuu dhiisuuf walii galu.'],
      ['Kaffaltii.', 'Waan bitaan tokko bilbila tokkoof kaffalu isinii fi dubbataan inni kaan 50/50 qooddattu. Kaffaltiin kan raawwatamu yoo bilbilli fudhatamee hayyamni kennameef qofa; bilbilli hundi hayyama hin argatu. Qarshii {min} irraa eegaltanii gara telebirr baasuu dandeessu.'],
      ['Filannoo keessan bilbila hundumaa irratti.', 'Bilbila hundumaa booda isin murteessitu. Isin ykn dubbataan inni kaan yoo diddan, waraabbiin ni haqama.'],
      ['Yaada jijjiiruu.', 'Osoo bilbilli hayyama hin argatin dura raggaasisa keessan kaasuu dandeessu. Erga hayyamni kennamee booda bitaa sana irraa deebisuun hin danda\'amu, garuu irra deebiin hayyama hin argatu.'],
      ['Mirgoota keessan.', 'Yeroo kamiyyuu odeeffannoo keessan ilaaluu, sirreessuu ykn haquu gaafachuu dandeessu.'],
      ['Eenyutu makamuu danda\'a.', 'Umuriin keessan waggaa 18 ykn isaa ol ta\'uu qaba; nama haalawwan kanaaf hin walii galle waraabuu hin qabdan.']
    ],
    checks: [
      'Umuriin koo waggaa 18 ykn isaa ol.',
      'Unka kana dubbisee hubadheera.',
      'Bilbilli koo raggaasifamanii fi odeeffannoon piroofaayilii koo akka armaan olitti ibsametti dhaabbilee AI\'f hayyamaan akka kennaman nan walii gala.',
      'Kaffaltiin kan naaf raawwatamu bilbiloota fudhatamanii hayyama argataniif qofa akka ta\'e nan hubadha.',
      'Erga bilbilli hayyama argatee booda bitaa sana irraa deebisuun akka hin danda\'amne nan hubadha.'
    ],
    agree: 'Nan walii gala; herrega uumi',
    note: 'Qophii yaalii: hiikni kun kan qormaataa ti; hiikaa fi ogeessa seeraatiin ilaalamaa jira.'
  },
  'Tigrinya': {
    name: 'ትግርኛ',
    title: 'ስምምዕ ንምቕዳሕን ብፍቓድ ንምሃብን ድምጻዊ ዝርርባተይ',
    points: [
      ['እንታይ ንቕድሕ።', 'ኣብ እዋን ጻውዒት፡ ነፍሲ ወከፍ ስልኪ ናይ ባዕሉ ተዛራባይ ጥራይ ብፍሉይ ትራክ ይቕድሕ። ከምኡ\'ውን ሓበሬታ መግለጺኹም ንሕዝ፤ ደረጃ ዕድመ፡ ጾታ፡ ቋንቋ፡ ላህጃ፡ ክልልን ዝመረጽኩምዎም ኣርእስታትን።'],
      ['እንታይ ንገብረሉ።', 'ንስኹምን እቲ ካልኣይ ተዛራባይን ክልተኹም ነቲ ጻውዒት እንተ ኣጽዲቕኩሞ፡ ነቲ ቅዳሕን ሓበሬታ መግለጺኹምን ንAI ዝሰርሑ ትካላት፡ ከም ምልላይ ዘረባን ሓገዝቲ ድምጽን፡ ብፍቓድ ክንህቦ ንኽእል።'],
      ['ፈጺምና ዘይነካፍሎ።', 'ሽምኩም፡ ቁጽሪ ስልክኹም፡ ርክባትኩምን «ብዛዕባይ» ዝብል ጽሑፍኩምን ናብ ዓደግቲ ኣይለኣኹን። ኣብ ጻውዒት ዝተጠቕሱ ኣስማትን ቁጽርታትን ቅድሚ ምክፋል ይእለዩ።'],
      ['ዓደግቲ ክገብርዎ ዘይፍቀደሎም።', 'ዓደግቲ ንዓኹም ንምልላይ ከይፍትኑን ንድምጽኹም ቀዲሖም ሰብ-ሰርሖ ድምጽኹም ከይሰርሑን ይሰማምዑ።'],
      ['ክፍሊት።', 'ዓዳጊ ንሓደ ጻውዒት ዝኸፍሎ ንስኹምን እቲ ካልኣይ ተዛራባይን 50/50 ትማቐልዎ። ክፍሊት ዝፍጸም ጻውዒት ተቐባልነት ረኺቡ ፍቓድ ምስ ተዋህቦ ጥራይ እዩ፤ ኩሉ ጻውዒት ፍቓድ ኣይረክብን። ካብ ብር {min} ጀሚርኩም ናብ ቴሌብር ከተውጽኡ ትኽእሉ።'],
      ['ኣብ ነፍሲ ወከፍ ጻውዒት ምርጫኹም።', 'ድሕሪ ነፍሲ ወከፍ ጻውዒት ንስኹም ትውስኑ። ንስኹም ወይ እቲ ካልኣይ ተዛራባይ እንተ ኣበኹም፡ እቲ ቅዳሕ ይድምሰስ።'],
      ['ሓሳብኩም ምቕያር።', 'ጻውዒት ፍቓድ ቅድሚ ምርካቡ ምጽዳቕኩም ክትስሕቡ ትኽእሉ። ፍቓድ ምስ ተዋህበ ካብቲ ዓዳጊ ምምላሱ ኣይከኣልን፡ ግን ደጊሙ ፍቓድ ኣይወሃቦን።'],
      ['መሰላትኩም።', 'ኣብ ዝኾነ እዋን ሓበሬታኹም ክትርእዩ፡ ከተኣርሙ ወይ ክድምሰስ ክትሓቱ ትኽእሉ።'],
      ['መን ክጽንበር ይኽእል።', 'ዕድሜኹም 18 ወይ ልዕሊኡ ክኸውን ኣለዎ፤ ነዞም ውዕላት ዘይተሰማምዐ ሰብ ክትቀድሑ የብልኩምን።']
    ],
    checks: [
      'ዕድመይ 18 ወይ ልዕሊኡ እዩ።',
      'ነዚ ቅጥዒ ኣንቢበ ተረዲኡኒ እዩ።',
      'ዝጸደቑ ጻውዒታተይን ሓበሬታ መግለጺየይን ከምቲ ኣብ ላዕሊ ዝተገልጸ ንAI ትካላት ብፍቓድ ክወሃቡ እሰማማዕ።',
      'ክፍሊት ዝረክብ ተቐባልነት ረኺቦም ፍቓድ ንዝተዋህቦም ጻውዒታት ጥራይ ምዃኑ ተረዲኡኒ እዩ።',
      'ጻውዒት ፍቓድ ምስ ተዋህቦ ካብቲ ዓዳጊ ምምላሱ ከም ዘይከኣል ተረዲኡኒ እዩ።'
    ],
    agree: 'እሰማማዕ፤ ሕሳብ ፍጠር',
    note: 'ናይ ፈተነ ሕታም፦ እዚ ትርጉም ንድፊ እዩ፤ ብተርጓሚን ብሓኪም ሕግን ይግምገም ኣሎ።'
  },
  'Af-Somali': {
    name: 'Af-Soomaali',
    title: 'Oggolaanshaha duubista iyo shatiga wada-hadallada codkayga',
    points: [
      ['Waxa aan duubno.', 'Inta wicitaanku socdo, telefoon kastaa wuxuu duubaa oo keliya qofka isaga ku hadlaya, raad gooni ah. Waxaan sidoo kale haynaa xogta astaantaada: da\'da, jinsiga, luqadda, lahjadda, gobolka iyo mawduucyada aad dooratay.'],
      ['Waxa aan ku sameyno.', 'Haddii adiga iyo qofka kale labadiinuba ansixisaan wicitaanka, waxaan duubista iyo xogta astaantaada shati ahaan u siin karnaa shirkadaha dhisa AI, sida aqoonsiga hadalka iyo kaaliyeyaasha codka.'],
      ['Waxa aanan weligeen la wadaagin.', 'Magacaaga, lambarka telefoonkaaga, xiriiradaada iyo qoraalka "nafahayga" looma diro iibsadayaasha. Magacyada iyo lambarrada lagu sheego wicitaanka waa la tirtiraa ka hor inta aan la wadaagin.'],
      ['Waxa iibsadayaashu aysan samayn karin.', 'Iibsadayaashu waxay ogolaadaan inaysan isku dayin inay ku aqoonsadaan, oo aysan codkaaga ka samayn cod macmal ah oo adiga ku dayanaya.'],
      ['Lacag-bixinta.', 'Waxa iibsaduhu ku bixiyo wicitaan, adiga iyo qofka kale ayaa 50/50 u qaybsanaya. Lacag waxaa lagu siiyaa oo keliya marka wicitaan la aqbalo oo shati la siiyo; wicitaan kastaa shati ma helo. Waxaad u bixi kartaa telebirr laga bilaabo ETB {min}.'],
      ['Doorashadaada wicitaan kasta.', 'Wicitaan kasta kadib adigaa go\'aansada. Haddii adiga ama qofka kale diidaan, duubista waa la tirtiraa.'],
      ['Beddelidda go\'aankaaga.', 'Waad ka noqon kartaa ansixintaada ka hor inta aan wicitaanka shati la siin. Marka shati la siiyo, lagama celin karo iibsadahaas, laakiin mar dambe shati lama siin doono.'],
      ['Xuquuqdaada.', 'Waqti kasta waxaad codsan kartaa inaad aragto, saxdo ama tirtirto xogtaada.'],
      ['Yaa ku biiri kara.', 'Waa inaad tahay 18 jir ama ka weyn, waana inaadan duubin qof aan ku raacsanayn shuruudahan.']
    ],
    checks: [
      'Waxaan ahay 18 jir ama ka weyn.',
      'Foomkan waan akhriyay oo waan fahmay.',
      'Waan oggolahay in wicitaannadayda la ansixiyay iyo xogta astaantayda shati ahaan loo siiyo shirkadaha AI sida kor lagu sharxay.',
      'Waan fahmay in lacag la i siinayo oo keliya wicitaannada la aqbalo oo shati la siiyo.',
      'Waan fahmay in marka wicitaan shati la siiyo aan laga celin karin iibsadahaas.'
    ],
    agree: 'Waan oggolahay; samee akoon',
    note: 'Nooca tijaabada: turjumaaddan waa qabyo; waxaa dib u eegaya turjubaan iyo qareen.'
  }
};
