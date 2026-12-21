'use strict';
/* Reads a photo of printed sheet music with Claude and gets back ABC. Runs only when asked, needs the internet
   and the user's own API key. The ABC then goes through the same import and checks as a pasted tune. */

const Reader = (() => {
  const PROMPT = [
    'You transcribe printed sheet music for traditional fiddle tunes into ABC notation (standard 2.1).',
    'Transcribe exactly what is printed. Do not correct, simplify, add ornaments or invent notes.',
    'Rules:',
    '- One tune. Header lines in this order: X:1, T: (title as printed), C: (composer if printed), R: (tune type if printed or obvious from the title, e.g. reel, jig, slip jig, hornpipe, polka), M: (time signature as printed; C for common time, C| for cut time), L: (choose 1/8 for most tunes, 1/16 if the tune is mostly semiquavers), K: (the key signature).',
    '- K: a key signature alone does not say the mode. Write the mode only if the page names it or the tune clearly ends and centres on that note (e.g. K:Edor, K:Amix, K:Gm). If unsure, write the major key for the signature and add the comment line %? Mode not certain.',
    '- Keep every bar as printed, one ABC bar per printed bar, with the exact bar lines: |, ||, |], |: and :|, and first and second endings as [1 and [2.',
    '- Keep note lengths exact, including dotted notes, ties (-), triplets ((3), rests (z) and a pickup bar if there is one.',
    '- Write accidentals only where printed (^ sharp, _ flat, = natural). Use correct octaves: C is middle C, c the octave above, c\' above that, G, below middle C.',
    '- Chord symbols printed above the stave go in double quotes right before the note they sit over, e.g. "Am"A2. Do not add chords that are not printed.',
    '- Grace notes in {}, rolls as ~, trills as T, bowing marks as u (up) and v (down), only where printed.',
    '- Put notes that are beamed together without spaces, and a space where the beaming breaks.',
    '- If any bar or symbol is unclear, still give your best reading, and add a comment line right after that line of music: %? Bar N: what is unclear.',
    'Reply with only the ABC inside one ```abc code block.',
  ].join('\n');

  function downscale(file, maxSide) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        const g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.88).split(',')[1]);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file could not be opened as a picture.')); };
      img.src = url;
    });
  }

  function extractAbc(text) {
    const m = /```(?:abc)?\s*\n([\s\S]*?)```/.exec(text);
    const body = m ? m[1] : text;
    const at = body.search(/^X:/m);
    return (at >= 0 ? body.slice(at) : body).trim();
  }

  async function read(files, key, model, onStatus) {
    if (!navigator.onLine) throw new Error('Reading a photo needs the internet. Connect and try again, or paste the tune as ABC.');
    onStatus('Preparing the photo…');
    const images = [];
    for (const f of files) images.push(await downscale(f, 2000));
    onStatus('Claude is reading the music. This can take up to a minute…');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 150000);
    let res;
    try {
      res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST', signal: ctrl.signal,
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({
          model, max_tokens: 8000, system: PROMPT,
          messages: [{ role: 'user', content: images.map((b) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b } }))
            .concat([{ type: 'text', text: images.length > 1 ? 'These photos are pages of one tune, in order. Transcribe it to ABC.' : 'Transcribe this tune to ABC.' }]) }],
        }),
      });
    } catch (e) {
      throw new Error(e.name === 'AbortError' ? 'Claude took too long to answer. Try again, or with a clearer photo.' : 'Could not reach Claude. Check the internet connection.');
    } finally { clearTimeout(timer); }
    let data = null;
    try { data = await res.json(); } catch (e) { /* not JSON */ }
    if (!res.ok) {
      const msg = data && data.error && data.error.message ? data.error.message : 'error ' + res.status;
      if (res.status === 401) throw new Error('The API key was not accepted. Check it in the settings below.');
      if (res.status === 429 || res.status === 529) throw new Error('Claude is busy right now. Try again in a minute.');
      throw new Error('Claude could not read it: ' + msg);
    }
    const text = (data.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
    const abc = extractAbc(text);
    if (!/K:/.test(abc)) throw new Error('Claude did not find a tune in that photo. Try a straighter, closer photo of one tune.');
    return abc;
  }

  return { read, extractAbc, PROMPT };
})();

if (typeof module !== 'undefined') module.exports = { Reader };
