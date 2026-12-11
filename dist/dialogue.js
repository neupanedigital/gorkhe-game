(function (root) {
  'use strict';
  const lines = {
    intro: { speaker: 0, arjun: true, file: 'intro-arjun', text: 'गोरखाको माटो छोएर कसम—हराएको खुकुरी फिर्ता ल्याएरै छाड्छु।' },
    maya: { speaker: 7, text: 'बाटो लामो छ बाबु, तर हिम्मत नहार।' },
    tea: { speaker: 4, text: 'एक कप चिया खाएर जानुस्, गोर्खेको जाँगर बढ्छ।' },
    laure: { speaker: 5, text: 'खुकुरी रिसले होइन, न्यायका लागि चलाउनू।' },
    sani: { speaker: 7, text: 'हाम्रो गाउँको नाम नक्साभरि चिनाउनु है!' },
    taxi: { speaker: 4, text: 'त्रिशूलीको बाटो घुमाउरो छ, बिस्तारै चलाउनुस्।' },
    elder: { speaker: 5, text: 'इतिहास जोगाउने मान्छे नै साँचो गोर्खे हो।' },
    didi: { speaker: 7, text: 'नुवाकोट दरबारमाथि आजकल शंकास्पद मान्छे देखिन्छन्।' },
    farmer: { speaker: 4, text: 'हाम्रो माटोको गन्ध संसारमै बेग्लै छ।' },
    durga: { speaker: 5, text: 'दरबारको खुकुरी हरायो, सहिष्णु।' },
    mission: { speaker: 5, text: 'सहिष्णु, ऐतिहासिक खुकुरी तुवेतिर लगिएको छ। पहिले मनकामनाको बाटो सुरक्षित गर।' },
    rival: { speaker: 4, text: 'यो बाटो अब हाम्रो हो! फर्केर जा!' },
    pilot: { speaker: 0, text: 'प्लेन उडाउन पहिले गति बढाऊ। हेलिकप्टर भने यही ठाउँबाट सिधै माथि जान्छ।' },
    city: { speaker: 7, text: 'त्रिशूली सहरमा स्वागत छ। पक्की सडक समात्नुभयो भने विदुर पुग्नुहुन्छ।' },
    ending: { speaker: 0, arjun: true, file: 'ending-arjun', text: 'खुकुरी फिर्ता आयो। गोरखाका गाउँ र सहर जोड्ने बाटो फेरि खुल्यो।' },
    askNews: { speaker: 0, arjun: true, text: 'नमस्ते! यहाँ के खबर छ?' },
    askHill: { speaker: 0, arjun: true, text: 'यो पहाड चढ्ने बाटो कता छ?' },
    askForest: { speaker: 0, arjun: true, text: 'जंगलमा कस्ता जनावर भेटिन्छन्?' },
    askKnife: { speaker: 0, arjun: true, text: 'दुर्गा दाइ, हराएको खुकुरी कहाँ छ?' },
    answerHill: { speaker: 5, text: 'नक्सामा देउरालीको उकालो वा बारपाकको उकालो छान। बाटोको फेदमा पुगेर चिन्ह हेर।' },
    answerForest: { speaker: 7, text: 'देउराली र बारपाकका जंगलमा मृग, बँदेल, बाघ, भालु, स्याल र बाँदर भेटिन्छन्।' },
    answerBrief: { speaker: 4, text: 'हामी अहिले चौकमा छौँ। जंगलतिर जान नक्सा हेर।' }
  };
  if (typeof module === 'object') module.exports = lines;
  else root.GorkheDialogue = lines;
})(typeof window === 'object' ? window : globalThis);
