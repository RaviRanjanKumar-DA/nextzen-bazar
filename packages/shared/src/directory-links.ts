/**
 * How the city directory connects to the rest of the site. For each directory category: what people
 * usually go there for, and which product and home service pages sell the same thing.
 * `offers` describes the kind of place, never one shop. Its words are also searchable, so "atta"
 * finds grocery shops.
 */
interface CategoryLinks {
  offersEn: string;
  offersHi: string;
  shop?: string[]; // SHOP_CATEGORIES slugs
  services?: string[]; // SERVICE_CATEGORIES slugs
}

const link = (offersEn: string, offersHi: string, shop?: string, services?: string) => ({
  offersEn,
  offersHi,
  ...(shop ? { shop: shop.split(' ') } : {}),
  ...(services ? { services: services.split(' ') } : {}),
});

export const DIRECTORY_LINKS: Record<string, CategoryLinks> = {
  grocery: link(
    'Atta, rice, dal, oil, sugar, masala, soap, vegetables, fruit, milk',
    'आटा, चावल, दाल, तेल, चीनी, मसाला, साबुन, सब्ज़ी, फल, दूध',
    'grocery fruits-vegetables puja',
  ),
  'medical-shops': link(
    'Medicines, syrup, bandage, BP machine, sugar test strips, baby food',
    'दवाइयाँ, सिरप, पट्टी, बीपी मशीन, शुगर टेस्ट स्ट्रिप, बेबी फ़ूड',
  ),
  doctors: link(
    'Check-up, fever, child specialist, skin, bone, heart, homeopathy',
    'जाँच, बुखार, बच्चों के डॉक्टर, त्वचा, हड्डी, दिल, होम्योपैथी',
  ),
  hospitals: link(
    'Emergency, admission, operation, delivery, ICU',
    'इमरजेंसी, भर्ती, ऑपरेशन, डिलीवरी, आईसीयू',
  ),
  dentists: link(
    'Tooth pain, filling, root canal, braces, cleaning of teeth',
    'दाँत दर्द, फिलिंग, रूट कैनाल, ब्रेसेस, दाँतों की सफ़ाई',
  ),
  'eye-care': link(
    'Eye test, glasses, lenses, cataract check-up',
    'आँखों की जाँच, चश्मा, लेंस, मोतियाबिंद की जाँच',
  ),
  labs: link(
    'Blood test, sugar, thyroid, X-ray, ultrasound, ECG',
    'खून की जाँच, शुगर, थायरॉइड, एक्स-रे, अल्ट्रासाउंड, ईसीजी',
  ),
  transport: link('Buses, trains, parcel and courier', 'बस, ट्रेन, पार्सल और कूरियर'),
  'travel-taxi': link(
    'Car with driver, tour packages, bus, train and flight tickets',
    'ड्राइवर के साथ कार, टूर पैकेज, बस, ट्रेन और फ़्लाइट टिकट',
  ),
  hotels: link(
    'Rooms, family stay, halls for weddings and parties',
    'कमरे, परिवार के साथ ठहरना, शादी और पार्टी के हॉल',
  ),
  restaurants: link(
    'Veg and non-veg meals, biryani, pizza, chowmein, tea, coffee',
    'वेज और नॉन-वेज खाना, बिरयानी, पिज़्ज़ा, चाउमीन, चाय, कॉफ़ी',
  ),
  'sweets-bakery': link(
    'Laddu, barfi, rasgulla, samosa, namkeen, birthday cake',
    'लड्डू, बर्फ़ी, रसगुल्ला, समोसा, नमकीन, जन्मदिन का केक',
    'sweets-snacks',
  ),
  clothing: link(
    'Sarees, suits, shirts, jeans, kids wear, school uniform, tailoring',
    'साड़ी, सूट, शर्ट, जींस, बच्चों के कपड़े, स्कूल ड्रेस, सिलाई',
    'fashion',
  ),
  footwear: link(
    'Shoes, sandals, slippers, school shoes, bags, suitcase',
    'जूते, सैंडल, चप्पल, स्कूल के जूते, बैग, सूटकेस',
    'footwear',
  ),
  jewellery: link(
    'Gold and silver ornaments, rings, mangalsutra, watches',
    'सोने-चाँदी के गहने, अंगूठी, मंगलसूत्र, घड़ी',
    'jewellery',
  ),
  mobiles: link(
    'New phones, chargers, covers, earphones, screen repair, SIM',
    'नए फ़ोन, चार्जर, कवर, ईयरफ़ोन, स्क्रीन रिपेयर, सिम',
    'mobiles',
  ),
  electronics: link(
    'TV, fridge, washing machine, AC, cooler, fan, laptop, printer, inverter, wires',
    'टीवी, फ्रिज, वॉशिंग मशीन, एसी, कूलर, पंखा, लैपटॉप, प्रिंटर, इन्वर्टर, तार',
    'electronics',
    'electrician ac-cooler appliance-repair',
  ),
  'furniture-home': link(
    'Bed, sofa, almirah, table, chair, mattress, utensils, curtains',
    'पलंग, सोफ़ा, अलमारी, मेज़, कुर्सी, गद्दा, बर्तन, पर्दे',
    'home-kitchen',
    'carpenter',
  ),
  'hardware-building': link(
    'Cement, rods, tiles, paint, pipes, taps, plywood, tools',
    'सीमेंट, सरिया, टाइल्स, पेंट, पाइप, नल, प्लाईवुड, औज़ार',
    'hardware',
    'plumber painter carpenter electrician',
  ),
  'books-stationery': link(
    'School books, notebooks, pens, exam guides, office stationery',
    'स्कूल की किताबें, कॉपी, पेन, परीक्षा गाइड, ऑफ़िस स्टेशनरी',
    'stationery',
  ),
  'malls-stores': link(
    'Clothes, gifts, toys, home items, daily needs',
    'कपड़े, गिफ्ट, खिलौने, घर का सामान, रोज़ की चीज़ें',
    'fashion home-kitchen baby-toys',
  ),
  'agriculture-garden': link(
    'Seeds, fertilizer, pesticide, plants, animal feed, farm tools',
    'बीज, खाद, कीटनाशक, पौधे, पशु आहार, खेती के औज़ार',
    'garden',
  ),
  'vehicle-showrooms': link(
    'New and used bikes, scooters, cars, e-rickshaws, tractors',
    'नई और पुरानी बाइक, स्कूटर, कार, ई-रिक्शा, ट्रैक्टर',
  ),
  'vehicle-repair': link(
    'Bike and car servicing, puncture, tyres, engine oil, battery, spare parts',
    'बाइक और कार सर्विसिंग, पंचर, टायर, इंजन ऑयल, बैटरी, पुर्ज़े',
    undefined,
    'bike-car-repair',
  ),
  'petrol-pumps': link('Petrol, diesel, CNG, air for tyres', 'पेट्रोल, डीज़ल, सीएनजी, टायर में हवा'),
  'home-services': link(
    'House design, interior work, building work, dry cleaning, laundry',
    'घर का नक्शा, इंटीरियर, निर्माण का काम, ड्राई क्लीन, लॉन्ड्री',
    undefined,
    'cleaning painter carpenter pest-control laundry',
  ),
  'repair-workers': link(
    'Electrician, plumber, carpenter, painter, AC, RO, fridge and washing machine repair',
    'बिजली मिस्त्री, प्लंबर, बढ़ई, पेंटर, एसी, आरओ, फ्रिज और वॉशिंग मशीन रिपेयर',
    'hardware',
    'electrician plumber ac-cooler appliance-repair carpenter painter',
  ),
  'gas-agencies': link(
    'New gas connection, cylinder refill, regulator, pipe',
    'नया गैस कनेक्शन, सिलेंडर रिफिल, रेगुलेटर, पाइप',
  ),
  beauty: link(
    'Haircut, facial, bridal makeup, threading, mehndi, cosmetics',
    'बाल कटाई, फेशियल, दुल्हन मेकअप, थ्रेडिंग, मेहंदी, कॉस्मेटिक्स',
    'beauty',
    'beautician',
  ),
  'events-photo': link(
    'Wedding photos, video, DJ, tent, decoration, catering',
    'शादी की फ़ोटो, वीडियो, डीजे, टेंट, सजावट, कैटरिंग',
    undefined,
    'photographer',
  ),
  'printing-digital': link(
    'Photocopy, print, online forms, Aadhaar and PAN work, banners, visiting cards',
    'फोटोकॉपी, प्रिंट, ऑनलाइन फ़ॉर्म, आधार और पैन का काम, बैनर, विज़िटिंग कार्ड',
  ),
  professional: link(
    'Legal advice, court papers, GST, income tax return, accounts',
    'कानूनी सलाह, कोर्ट के कागज़, जीएसटी, इनकम टैक्स रिटर्न, हिसाब-किताब',
  ),
  property: link(
    'Land, plots, houses, flats, rooms on rent',
    'ज़मीन, प्लॉट, मकान, फ्लैट, किराये का कमरा',
    undefined,
    'painter cleaning pest-control',
  ),
  'gym-sports': link(
    'Gym, yoga, dance, karate, cricket, badminton',
    'जिम, योग, डांस, कराटे, क्रिकेट, बैडमिंटन',
    'sports',
  ),
  schools: link(
    'Admission, nursery to class 12, hostel',
    'दाखिला, नर्सरी से कक्षा 12, हॉस्टल',
    'stationery',
  ),
  coaching: link(
    'Board exams, NEET, JEE, SSC, BPSC, spoken English, computer course',
    'बोर्ड परीक्षा, नीट, जेईई, एसएससी, बीपीएससी, स्पोकन इंग्लिश, कंप्यूटर कोर्स',
    'stationery',
  ),
  worship: link('Puja, prayer, festivals', 'पूजा, प्रार्थना, त्योहार', 'puja'),
};

/** Words people type for each home service, next to its own English and Hindi name. */
export const SERVICE_WORDS: Record<string, string> = {
  electrician: 'electrician bijli mistri wiring switch fan light mcb बिजली मिस्त्री वायरिंग पंखा',
  plumber: 'plumber nal pipe tap leak tanki motor toilet प्लंबर नल पाइप टंकी मोटर',
  'ac-cooler': 'ac cooler gas एसी कूलर',
  'appliance-repair':
    'fridge washing machine tv ro geyser mixer repair फ्रिज वॉशिंग टीवी आरओ गीजर रिपेयर',
  carpenter: 'carpenter badhai barhai furniture door lock बढ़ई फर्नीचर दरवाजा ताला',
  cleaning: 'cleaning safai bathroom kitchen sofa सफाई बाथरूम',
  painter: 'painter paint putty rang पेंटर पेंट पुट्टी',
  'pest-control': 'pest cockroach termite deemak machhar कीट दीमक कॉकरोच मच्छर',
  'bike-car-repair': 'mechanic puncture servicing garage मैकेनिक पंचर सर्विसिंग गैराज',
  beautician:
    'beautician parlour parlor facial threading mehndi mehandi makeup ब्यूटीशियन पार्लर फेशियल थ्रेडिंग मेहंदी मेकअप',
  laundry: 'laundry dhobi dhulai dryclean लॉन्ड्री धोबी धुलाई',
  photographer: 'photographer photography video फोटोग्राफर फोटोग्राफी वीडियो',
};

/** The same for each product category. Only words that clearly mean buying that product. */
export const SHOP_WORDS: Record<string, string> = {
  grocery:
    'grocery kirana ration atta rice chawal dal oil tel sugar chini masala soap किराना राशन आटा चावल दाल तेल चीनी मसाला साबुन',
  'fruits-vegetables':
    'fruit fruits vegetable vegetables sabji sabzi phal aloo pyaz सब्जी सब्जियां फल आलू प्याज',
  'sweets-snacks': 'sweets mithai laddu namkeen snacks biscuit मिठाई लड्डू नमकीन बिस्कुट',
  fashion:
    'clothes kapda kapde saree sari shirt jeans suit kurta garments कपड़ा कपड़े साड़ी शर्ट जींस सूट कुर्ता',
  footwear: 'shoes shoe joota jute chappal sandal slippers जूता जूते चप्पल सैंडल',
  mobiles: 'mobile phone charger earphone smartphone मोबाइल फोन चार्जर ईयरफोन',
  electronics:
    'electronics tv fridge cooler fan laptop computer inverter टीवी फ्रिज कूलर पंखा लैपटॉप इन्वर्टर',
  'home-kitchen': 'bartan utensils kitchen mattress curtain bedsheet बर्तन गद्दा पर्दा चादर',
  beauty: 'cosmetics cream shampoo lipstick कॉस्मेटिक क्रीम शैंपू लिपस्टिक',
  'baby-toys': 'toys toy khilona diaper खिलौना खिलौने डायपर',
  stationery: 'books kitab copy pen stationery notebook किताब कॉपी पेन स्टेशनरी',
  puja: 'puja pooja agarbatti diya पूजा अगरबत्ती दीया',
  sports: 'cricket bat football badminton क्रिकेट बैट फुटबॉल बैडमिंटन',
  hardware: 'hardware tools cement paint pipe हार्डवेयर औजार सीमेंट पेंट पाइप',
  garden: 'plant plants seeds beej gamla khad पौधे बीज गमला खाद',
  jewellery: 'jewellery jewelry watch ghadi bangles earrings गहने घड़ी चूड़ी झुमके',
};

const words = (s: string) =>
  s
    .normalize('NFD')
    .toLowerCase()
    .replace(/\u093c/g, '')
    .replace(/\u0901/g, '\u0902')
    .normalize('NFC')
    .split(/[^\p{L}\p{M}\p{N}]+/u);

const index = (list: Record<string, string>) =>
  Object.entries(list).map(([slug, text]) => [slug, new Set(words(text))] as const);
const SHOP_INDEX = index(SHOP_WORDS);
const SERVICE_INDEX = index(SERVICE_WORDS);

/** Product and home service pages that fit a directory category, or the words someone typed. */
export function siteLinks({ category, q }: { category?: string; q?: string }): {
  shop: string[];
  services: string[];
} {
  const own = category ? DIRECTORY_LINKS[category] : undefined;
  if (own || !q) return { shop: own?.shop ?? [], services: own?.services ?? [] };
  const typed = words(q).filter(Boolean);
  const hits = (list: typeof SHOP_INDEX) =>
    list.filter(([, known]) => typed.some((w) => known.has(w))).map(([slug]) => slug);
  return { shop: hits(SHOP_INDEX), services: hits(SERVICE_INDEX) };
}
