// Conversation profile options and story prompts used for matching and for labelling calls.
// Prompts are in English, with Amharic for Amharic calls. Amharic text: draft, to be checked by a native editor.

export const PERSONALITIES = ['Outgoing', 'Reserved', 'In between'];
export const STYLES = ['Storyteller', 'Good listener', 'Asks questions', 'Makes people laugh'];
export const CONSENT_LANGUAGES = ['English', 'Amharic', 'Afaan Oromo', 'Tigrinya', 'Af-Somali'];

export const TOPICS = {
  'Family & childhood': [
    ['Tell a story from your childhood that your family still talks about.', 'ቤተሰብዎ እስካሁን የሚያወሩት የልጅነት ታሪክዎን ይንገሩ።'],
    ['Who raised you, and what did they teach you that you still use?', 'ማን አሳደገዎት? ያስተማሩዎትና አሁንም የሚጠቀሙበት ነገር ምንድን ነው?']],
  'Village & countryside life': [
    ['Describe a normal day in the place where you grew up.', 'ያደጉበት ቦታ ላይ አንድ ተራ ቀን ምን ይመስል እንደነበር ይግለጹ።'],
    ['What do people in the countryside know that city people don’t?', 'የገጠር ሰዎች የሚያውቁትና የከተማ ሰዎች የማያውቁት ምንድን ነው?']],
  'City life': [
    ['What changed most in your city in the last ten years?', 'ባለፉት አስር ዓመታት በከተማዎ ውስጥ በጣም የተቀየረው ምንድን ነው?'],
    ['Tell about a funny or strange thing that happened to you in a taxi or bus.', 'በታክሲ ወይም በአውቶቡስ ላይ ያጋጠመዎትን አስቂኝ ወይም እንግዳ ነገር ይንገሩ።']],
  'Work & business': [
    ['How did you get your first job or start your business?', 'የመጀመሪያ ሥራዎን እንዴት አገኙ ወይም ንግድዎን እንዴት ጀመሩ?'],
    ['What is the hardest day you have had at work?', 'በሥራ ላይ ያሳለፉት በጣም ከባድ ቀን የትኛው ነው?']],
  'School & university': [
    ['Which teacher do you remember most, and why?', 'በጣም የሚያስታውሱት መምህር ማን ነው? ለምን?'],
    ['Tell about your exam days or your first days at university.', 'ስለ ፈተና ቀናትዎ ወይም በዩኒቨርሲቲ ስለ መጀመሪያ ቀናትዎ ይንገሩ።']],
  'Faith & holidays': [
    ['How does your family celebrate your favourite holiday?', 'ቤተሰብዎ የሚወዱትን በዓል እንዴት ያከብራሉ?'],
    ['Describe the food, songs and people at a holiday you remember well.', 'በደንብ የሚያስታውሱትን በዓል ምግቡን፣ ዘፈኑንና ሰዎቹን ይግለጹ።']],
  'Food & cooking': [
    ['How do you make your favourite dish, step by step?', 'የሚወዱትን ምግብ ደረጃ በደረጃ እንዴት ያዘጋጃሉ?'],
    ['What food reminds you of home?', 'ቤትዎን የሚያስታውስዎ ምግብ የትኛው ነው?']],
  'Coffee & neighbours': [
    ['What do people talk about at the coffee ceremony in your neighbourhood?', 'በሰፈርዎ የቡና ሥነ ሥርዓት ላይ ሰዎች ስለ ምን ያወራሉ?'],
    ['Tell about a neighbour who helped you.', 'የረዳዎትን ጎረቤት ይንገሩ።']],
  'Music & culture': [
    ['Which song takes you back to a special time? Tell the story.', 'ወደ ልዩ ጊዜ የሚመልስዎ ዘፈን የትኛው ነው? ታሪኩን ይንገሩ።'],
    ['What tradition from your area should never disappear?', 'ከአካባቢዎ መቼም መጥፋት የሌለበት ባህል የትኛው ነው?']],
  'Football & sport': [
    ['Tell about the most exciting match you ever watched or played.', 'ያዩት ወይም የተጫወቱት በጣም አጓጊ ጨዋታ ይንገሩ።'],
    ['Who is the best player you have seen, and why?', 'ያዩት ምርጡ ተጫዋች ማን ነው? ለምን?']],
  'Love & marriage': [
    ['How did your parents or grandparents meet?', 'ወላጆችዎ ወይም አያቶችዎ እንዴት ተገናኙ?'],
    ['Describe a wedding you will never forget.', 'መቼም የማይረሱትን ሰርግ ይግለጹ።']],
  'Travel & moving': [
    ['Tell about the longest journey you have made.', 'ያደረጉትን ረጅሙን ጉዞ ይንገሩ።'],
    ['What surprised you the first time you went to a new place?', 'ለመጀመሪያ ጊዜ ወደ አዲስ ቦታ ሲሄዱ ያስገረመዎት ምንድን ነው?']],
  'Animals & farming': [
    ['Tell about an animal you grew up with.', 'አብሮዎት ስላደገ እንስሳ ይንገሩ።'],
    ['How does your family farm or keep animals?', 'ቤተሰብዎ እንዴት ያርሳሉ ወይም እንስሳት ያረባሉ?']],
  'Health & daily life': [
    ['What does a normal morning look like for you?', 'የእርስዎ ተራ ጠዋት ምን ይመስላል?'],
    ['What home remedies did your family use when you were young?', 'በልጅነትዎ ቤተሰብዎ ይጠቀሙባቸው የነበሩ የባህል መድኃኒቶች ምንድን ናቸው?']],
  'Money & prices': [
    ['What could you buy with 100 birr when you were young, and what can you buy now?', 'በልጅነትዎ በ100 ብር ምን መግዛት ይችሉ ነበር? አሁንስ?'],
    ['Tell about a time you saved up for something important.', 'ለአንድ አስፈላጊ ነገር ገንዘብ ያጠራቀሙበትን ጊዜ ይንገሩ።']],
  'Phones & technology': [
    ['How has your phone changed the way you live and work?', 'ስልክዎ አኗኗርዎንና አሠራርዎን እንዴት ቀየረው?'],
    ['Tell about the first time you used a mobile phone or the internet.', 'ለመጀመሪያ ጊዜ ሞባይል ስልክ ወይም ኢንተርኔት የተጠቀሙበትን ጊዜ ይንገሩ።']],
  'Funny stories': [
    ['What is the funniest thing that ever happened to you?', 'እስካሁን ያጋጠመዎት በጣም አስቂኝ ነገር ምንድን ነው?'],
    ['Tell about a misunderstanding that ended well.', 'በመልካም የተጠናቀቀ አለመግባባት ይንገሩ።']],
  'Dreams & plans': [
    ['Where do you see yourself in five years?', 'ከአምስት ዓመት በኋላ ራስዎን የት ያዩታል?'],
    ['If you could change one thing in your community, what would it be?', 'በማኅበረሰብዎ አንድ ነገር መቀየር ቢችሉ ምን ይቀይራሉ?']]
};
export const TOPIC_NAMES = Object.keys(TOPICS);

const parse = t => { try { const a = JSON.parse(t || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };
export const topicsOf = u => parse(u.topics);

/** How good a match two waiting speakers are. Higher is better. */
export function matchScore(u, v, recentPairs = new Set()) {
  const a = topicsOf(u), b = new Set(topicsOf(v));
  let s = 3 * a.filter(t => b.has(t)).length;
  const styles = [u.style, v.style];
  if (styles.includes('Storyteller') && (styles.includes('Good listener') || styles.includes('Asks questions'))) s += 2;
  if (u.personality && v.personality && u.personality !== v.personality) s += 1;
  if (recentPairs.has(v.id)) s -= 4; // prefer new conversation partners
  return s;
}

/** Topics two speakers share (or, if none, a mix of both), with prompts for the call. */
export function callTopics(u, v, language) {
  const a = topicsOf(u), b = topicsOf(v);
  let shared = a.filter(t => b.includes(t));
  if (!shared.length) shared = [...new Set([a[0], b[0], a[1], b[1]].filter(Boolean))];
  if (!shared.length) shared = ['Family & childhood', 'Food & cooking'];
  const prompts = [];
  for (const t of shared) for (const [en, am] of TOPICS[t] || []) prompts.push({ topic: t, text: en, local: language === 'Amharic' ? am : null });
  // interleave topics so the first few prompts cover different subjects
  prompts.sort((x, y) => (TOPICS[x.topic].findIndex(p => p[0] === x.text)) - (TOPICS[y.topic].findIndex(p => p[0] === y.text)));
  return { topics: shared.slice(0, 4), prompts: prompts.slice(0, 8) };
}
