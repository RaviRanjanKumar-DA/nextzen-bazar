import {
  APP_NAME,
  LEGAL_NAME,
  SUPPORT_PHONE,
  type PageContent,
  type PageSlug,
} from '@nextzen/shared';

/**
 * Starter text shown until the owner saves their own version from Admin → Pages.
 * Plain text: blank line = new paragraph, "## " = heading, "- " = bullet.
 * These are drafts, not legal advice — the owner should review them before launch.
 */
const who = `${APP_NAME} is run by ${LEGAL_NAME} (sole proprietor), Patna, Bihar.`;
const whoHi = `${APP_NAME} का संचालन ${LEGAL_NAME} (एकल स्वामी), पटना, बिहार द्वारा किया जाता है।`;
const contact = `Support and grievances: call or WhatsApp +91 ${SUPPORT_PHONE}. We reply within 48 hours and try to resolve complaints within 30 days.`;
const contactHi = `सहायता और शिकायत: +91 ${SUPPORT_PHONE} पर कॉल या WhatsApp करें। हम 48 घंटे में जवाब देते हैं और 30 दिन में शिकायत सुलझाने की कोशिश करते हैं।`;

export const PAGE_DRAFTS: Record<PageSlug, PageContent> = {
  about: {
    en: {
      title: 'About us',
      body: `${who}\n\nOne app for shopping, home services and help nearby — starting in Patna.\n\n## Why trust us\n- Verified sellers and service providers\n- Clear prices, no hidden charges\n- Real people on support\n\n${contact}`,
    },
    hi: {
      title: 'हमारे बारे में',
      body: `${whoHi}\n\nखरीदारी, घरेलू सेवाएँ और आसपास की मदद — एक ही ऐप में, पटना से शुरुआत।\n\n## भरोसा क्यों करें\n- जाँचे-परखे विक्रेता और सेवा प्रदाता\n- साफ़ कीमतें, कोई छिपा शुल्क नहीं\n- सहायता के लिए असली लोग\n\n${contactHi}`,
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
      body: `${who}\n\nBy using ${APP_NAME} you agree to these terms.\n\n- Give correct details and keep your login code private.\n- Sellers and service providers are responsible for their products and work; we check them and help resolve problems.\n- Prices and availability can change until you place an order.\n- We may block accounts that misuse the app.\n- Indian law applies; courts in Patna have jurisdiction.\n\n${contact}`,
    },
    hi: {
      title: 'उपयोग की शर्तें',
      body: `${whoHi}\n\n${APP_NAME} का उपयोग करके आप इन शर्तों से सहमत होते हैं।\n\n- सही जानकारी दें और लॉगिन कोड किसी को न बताएँ।\n- विक्रेता और सेवा प्रदाता अपने सामान और काम के लिए ज़िम्मेदार हैं; हम उनकी जाँच करते हैं और समस्या सुलझाने में मदद करते हैं।\n- ऑर्डर देने तक कीमत और उपलब्धता बदल सकती है।\n- ऐप का गलत उपयोग करने वाले खाते बंद किए जा सकते हैं।\n- भारतीय कानून लागू; न्यायक्षेत्र पटना।\n\n${contactHi}`,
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
      body: `- We deliver in live cities shown in the app (Patna first).\n- The delivery time and charge are shown before you pay.\n- You get updates by SMS/WhatsApp and in the app.\n- If no one is available, the delivery partner will call you; after two failed tries the order may be cancelled and refunded.\n\n${contact}`,
    },
    hi: {
      title: 'डिलीवरी नीति',
      body: `- हम ऐप में दिखाए गए शहरों में डिलीवरी करते हैं (पहले पटना)।\n- डिलीवरी का समय और शुल्क भुगतान से पहले दिखता है।\n- SMS/WhatsApp और ऐप में अपडेट मिलते हैं।\n- कोई न मिले तो डिलीवरी पार्टनर कॉल करेगा; दो बार असफल होने पर ऑर्डर रद्द कर रिफ़ंड किया जा सकता है।\n\n${contactHi}`,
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
};
