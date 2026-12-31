"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PAGE_DRAFTS = void 0;
const shared_1 = require("@nextzen/shared");
/**
 * Starter text shown until the owner saves their own version from Admin → Pages.
 * Plain text: blank line = new paragraph, "## " = heading, "- " = bullet.
 * These are drafts, not legal advice — the owner should review them before launch.
 */
const who = `${shared_1.APP_NAME} is run by ${shared_1.LEGAL_NAME} (sole proprietor), Patna, Bihar.`;
const whoHi = `${shared_1.APP_NAME} का संचालन ${shared_1.LEGAL_NAME} (एकल स्वामी), पटना, बिहार द्वारा किया जाता है।`;
const contact = `Support and grievances: call or WhatsApp +91 ${shared_1.SUPPORT_PHONE}. We reply within 48 hours and try to resolve complaints within 30 days.`;
const contactHi = `सहायता और शिकायत: +91 ${shared_1.SUPPORT_PHONE} पर कॉल या WhatsApp करें। हम 48 घंटे में जवाब देते हैं और 30 दिन में शिकायत सुलझाने की कोशिश करते हैं।`;
exports.PAGE_DRAFTS = {
    about: {
        en: {
            title: 'About us',
            body: `${who}\n\nOne app for shopping, home services and help nearby — starting in Bettiah and Motihari.\n\n## Why trust us\n- Verified sellers and service providers\n- Clear prices, no hidden charges\n- Real people on support\n\n${contact}`,
        },
        hi: {
            title: 'हमारे बारे में',
            body: `${whoHi}\n\nखरीदारी, घरेलू सेवाएँ और आसपास की मदद — एक ही ऐप में, बेतिया और मोतिहारी से शुरुआत।\n\n## भरोसा क्यों करें\n- जाँचे-परखे विक्रेता और सेवा प्रदाता\n- साफ़ कीमतें, कोई छिपा शुल्क नहीं\n- सहायता के लिए असली लोग\n\n${contactHi}`,
        },
    },
    privacy: {
        en: {
            title: 'Privacy policy',
            body: `${who}\n\n## What we collect\n- Mobile number, name, email (if you add it) and addresses\n- Orders, bookings and payments history\n- Device and log data to keep your account safe\n\n## How we use it\n- To deliver orders and services and to contact you about them\n- To prevent fraud and keep accounts secure\n- We never sell your data.\n\n## Your choices\n- Edit your profile any time in the app\n- Ask us to delete your account\n\n${contact}`,
        },
        hi: {
            title: 'गोपनीयता नीति',
            body: `${whoHi}\n\n## हम क्या लेते हैं\n- मोबाइल नंबर, नाम, ईमेल (अगर आप जोड़ें) और पते\n- ऑर्डर, बुकिंग और भुगतान का रिकॉर्ड\n- खाते की सुरक्षा के लिए डिवाइस और लॉग जानकारी\n\n## इसका उपयोग\n- ऑर्डर और सेवाएँ पहुँचाने और उनके बारे में संपर्क के लिए\n- धोखाधड़ी रोकने और खाता सुरक्षित रखने के लिए\n- हम आपकी जानकारी कभी नहीं बेचते।\n\n## आपके अधिकार\n- ऐप में कभी भी प्रोफ़ाइल बदलें\n- खाता हटाने के लिए हमसे कहें\n\n${contactHi}`,
        },
    },
    terms: {
        en: {
            title: 'Terms of use',
            body: `${who}\n\nBy using ${shared_1.APP_NAME} you agree to these terms.\n\n- Give correct details and keep your login code private.\n- Sellers and service providers are responsible for their products and work; we check them and help resolve problems.\n- Prices and availability can change until you place an order.\n- We may block accounts that misuse the app.\n- Indian law applies; courts in Patna have jurisdiction.\n\n${contact}`,
        },
        hi: {
            title: 'उपयोग की शर्तें',
            body: `${whoHi}\n\n${shared_1.APP_NAME} का उपयोग करके आप इन शर्तों से सहमत होते हैं।\n\n- सही जानकारी दें और लॉगिन कोड किसी को न बताएँ।\n- विक्रेता और सेवा प्रदाता अपने सामान और काम के लिए ज़िम्मेदार हैं; हम उनकी जाँच करते हैं और समस्या सुलझाने में मदद करते हैं।\n- ऑर्डर देने तक कीमत और उपलब्धता बदल सकती है।\n- ऐप का गलत उपयोग करने वाले खाते बंद किए जा सकते हैं।\n- भारतीय कानून लागू; न्यायक्षेत्र पटना।\n\n${contactHi}`,
        },
    },
    refund: {
        en: {
            title: 'Refund policy',
            body: `- Wrong, damaged or missing item: tell us within 48 hours of delivery with a photo.\n- Service not done as promised: tell us within 24 hours.\n- Approved refunds go back to the original payment method (or wallet, if you choose) within 5–7 working days.\n- Cash on delivery refunds go to your wallet or bank account.\n\n${contact}`,
        },
        hi: {
            title: 'रिफ़ंड नीति',
            body: `- गलत, टूटा या कम सामान: डिलीवरी के 48 घंटे में फ़ोटो के साथ बताएँ।\n- सेवा वादे के अनुसार नहीं हुई: 24 घंटे में बताएँ।\n- मंज़ूर रिफ़ंड 5–7 कार्यदिवस में उसी भुगतान तरीके (या आपकी पसंद पर वॉलेट) में आता है।\n- कैश ऑन डिलीवरी का रिफ़ंड वॉलेट या बैंक खाते में।\n\n${contactHi}`,
        },
    },
    shipping: {
        en: {
            title: 'Delivery policy',
            body: `- We deliver in live cities shown in the app (Bettiah and Motihari first).\n- The delivery time and charge are shown before you pay.\n- You get updates by SMS/WhatsApp and in the app.\n- If no one is available, the delivery partner will call you; after two failed tries the order may be cancelled and refunded.\n\n${contact}`,
        },
        hi: {
            title: 'डिलीवरी नीति',
            body: `- हम ऐप में दिखाए गए शहरों में डिलीवरी करते हैं (पहले बेतिया और मोतिहारी)।\n- डिलीवरी का समय और शुल्क भुगतान से पहले दिखता है।\n- SMS/WhatsApp और ऐप में अपडेट मिलते हैं।\n- कोई न मिले तो डिलीवरी पार्टनर कॉल करेगा; दो बार असफल होने पर ऑर्डर रद्द कर रिफ़ंड किया जा सकता है।\n\n${contactHi}`,
        },
    },
    cancellation: {
        en: {
            title: 'Cancellation policy',
            body: `- Orders: cancel free until the seller packs your order.\n- Home services: cancel free up to 2 hours before the slot; later cancellations may have a small visit charge shown in the app.\n- If we or the seller cancel, you get a full refund.\n\n${contact}`,
        },
        hi: {
            title: 'रद्द करने की नीति',
            body: `- ऑर्डर: विक्रेता के पैक करने तक मुफ़्त रद्द करें।\n- घरेलू सेवा: समय से 2 घंटे पहले तक मुफ़्त रद्द करें; बाद में रद्द करने पर ऐप में दिखाया गया छोटा विज़िट शुल्क लग सकता है।\n- अगर हम या विक्रेता रद्द करें तो पूरा रिफ़ंड मिलेगा।\n\n${contactHi}`,
        },
    },
    grievance: {
        en: {
            title: 'Grievance redressal',
            body: `${who}

If something went wrong with an order, a service or your account, tell us — we will fix it.

## How to raise a complaint
- Call or WhatsApp us, or write from the Help section in the app
- Share your order or booking number and what happened

## What happens next
- We acknowledge your complaint within 48 hours and give you a ticket number
- We resolve it within one month of receiving it
- Not happy with the answer? Ask for it to go to our Grievance Officer (details on this page)

You can also approach the National Consumer Helpline (1915) or consumer commission.`,
        },
        hi: {
            title: 'शिकायत निवारण',
            body: `${whoHi}

ऑर्डर, सेवा या खाते में कोई समस्या हो तो हमें बताएँ — हम सुलझाएँगे।

## शिकायत कैसे करें
- हमें कॉल या WhatsApp करें, या ऐप के सहायता सेक्शन से लिखें
- ऑर्डर या बुकिंग नंबर और समस्या बताएँ

## आगे क्या होगा
- 48 घंटे में शिकायत की पुष्टि और टिकट नंबर
- शिकायत मिलने के एक महीने के अंदर समाधान
- जवाब से संतुष्ट नहीं? शिकायत अधिकारी तक भेजने को कहें (विवरण इसी पेज पर)

आप राष्ट्रीय उपभोक्ता हेल्पलाइन (1915) या उपभोक्ता आयोग से भी संपर्क कर सकते हैं।`,
        },
    },
    disclaimer: {
        en: {
            title: 'Disclaimer',
            body: `- Product details, photos and prices are given by sellers; we check them but small differences can happen.
- Service providers are independent professionals verified by us.
- Health information in the app is general guidance, not medical advice — always consult a doctor.
- Government-document help is assistance only; final decisions are made by the government office.
- AI assistant answers can be wrong; please check important information.

${contact}`,
        },
        hi: {
            title: 'अस्वीकरण',
            body: `- सामान की जानकारी, फ़ोटो और कीमत विक्रेता देते हैं; हम जाँचते हैं, फिर भी थोड़ा अंतर हो सकता है।
- सेवा प्रदाता स्वतंत्र पेशेवर हैं जिनकी हमने जाँच की है।
- ऐप की स्वास्थ्य जानकारी सामान्य मार्गदर्शन है, डॉक्टरी सलाह नहीं — हमेशा डॉक्टर से मिलें।
- सरकारी दस्तावेज़ सहायता केवल मदद है; अंतिम फ़ैसला सरकारी दफ़्तर का होता है।
- AI सहायक के जवाब गलत हो सकते हैं; ज़रूरी जानकारी जाँच लें।

${contactHi}`,
        },
    },
};
//# sourceMappingURL=page-drafts.js.map