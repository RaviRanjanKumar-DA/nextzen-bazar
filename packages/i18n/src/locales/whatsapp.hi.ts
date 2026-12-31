import type { whatsappEn } from './whatsapp.en.js';

export const whatsappHi: typeof whatsappEn = {
  whatsapp: {
    sendCode: 'WhatsApp पर कोड पाएँ',
    sentTo: 'हमने {{phone}} के WhatsApp पर कोड भेजा है',
    loginNote:
      'वही नंबर डालें जिस पर WhatsApp हो। आपके ऑर्डर की ज़रूरी ख़बर भी वहीं आएगी; इसे खाते में बंद कर सकते हैं।',
    noCodes: 'कोड से लॉग इन अभी चालू नहीं है। स्टाफ़ पासवर्ड से लॉग इन कर सकता है।',
    alertsTitle: 'WhatsApp पर ऑर्डर की ख़बर',
    alertsText: 'स्वीकार, रास्ते में, रद्द और पैसे की वापसी। कोई विज्ञापन नहीं।',
    more: 'और जानकारी NextZen Bazar साइट पर अलर्ट में देखें।',
    adminTab: 'WhatsApp',
    adminIntro:
      'अपने Meta बिज़नेस खाते का WhatsApp Cloud API जोड़ें। फिर लॉगिन कोड और ऑर्डर की ख़बर WhatsApp से जाएगी। Meta हर संदेश के पैसे लेता है।',
    step1: '1. जोड़ें',
    phoneNumberId: 'Phone number ID',
    businessAccountId: 'WhatsApp Business Account ID',
    token: 'स्थायी access token',
    tokenSaved: 'टोकन सेव है, आख़िरी अक्षर {{last4}}',
    whereIds:
      'दोनों नंबर Meta for Developers > आपका ऐप > WhatsApp > API Setup में हैं। स्थायी टोकन Business settings > System users में बनाएँ, whatsapp_business_messaging और whatsapp_business_management के साथ।',
    useCodes: 'लॉगिन कोड WhatsApp से भेजें',
    useAlerts: 'ऑर्डर और बुकिंग की ख़बर WhatsApp से भेजें',
    step2: '2. संदेश Meta को भेजें',
    templatesText: 'इस्तेमाल से पहले Meta हर संदेश को हिंदी और अंग्रेज़ी में एक बार जाँचता है।',
    makeTemplates: 'बाकी संदेश भेजें',
    refresh: 'फिर से देखें',
    summary: '{{approved}} मंज़ूर, {{pending}} इंतज़ार में, {{rejected}} नामंज़ूर, {{missing}} नहीं भेजे',
    step3: '3. आज़माएँ',
    test: 'मुझे टेस्ट कोड भेजें',
    testSent: '{{phone}} पर भेजा। WhatsApp देखें।',
    codesReady: 'लॉगिन कोड WhatsApp से जा रहे हैं।',
    codesNotReady: 'लॉगिन कोड अभी WhatsApp से नहीं जा रहे।',
    problem: 'Meta का जवाब: {{text}}',
    loginText: 'लॉगिन कोड',
  },
};
