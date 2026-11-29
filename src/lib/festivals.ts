export interface FestivalPreset {
  id: string;
  name: string;
  text_en: string;
  text_bn: string;
}

export const FESTIVAL_PRESETS: FestivalPreset[] = [
  {
    id: "poila-boishakh",
    name: "Poila Boishakh (Bengali New Year)",
    text_en:
      "Shubho Noboborsho {customer_name}! 🎉 Wishing you and your family a joyful, prosperous New Year and many safe rides ahead. With love, {business_name} 🙏",
    text_bn:
      "শুভ নববর্ষ {customer_name}! 🎉 {business_name}-এর পক্ষ থেকে আপনাকে ও আপনার পরিবারকে জানাই নতুন বছরের আন্তরিক শুভেচ্ছা ও নিরাপদ যাত্রার কামনা 🙏",
  },
  {
    id: "durga-puja",
    name: "Durga Puja / Sharodiya",
    text_en:
      "Shubho Sharodiya {customer_name}! 🙏 May Maa Durga bless you with happiness, health and joyful festive rides. Warm wishes, {business_name} 🎉",
    text_bn:
      "শুভ শারদীয়া {customer_name}! 🙏 মায়ের আশীর্বাদে আপনার পুজোর দিনগুলো আনন্দে ও নিরাপদে কাটুক। শুভেচ্ছান্তে, {business_name} 🎉",
  },
  {
    id: "diwali",
    name: "Diwali & Kali Puja",
    text_en:
      "Happy Diwali & Shubho Kali Puja, {customer_name}! 🪔 Wishing your home light, prosperity and smooth, safe journeys. With love, {business_name} 😊",
    text_bn:
      "শুভ দীপাবলি ও কালীপুজো {customer_name}! 🪔 আলোর উৎসবে আপনার জীবন আনন্দ ও সমৃদ্ধিতে ভরে উঠুক। শুভেচ্ছান্তে, {business_name} 😊",
  },
  {
    id: "eid",
    name: "Eid Mubarak",
    text_en:
      "Eid Mubarak {customer_name}! 🌙 Wishing peace, happiness and safe journeys to you and your loved ones. Warm wishes, {business_name} 😊",
    text_bn:
      "ঈদ মোবারক {customer_name}! 🌙 আপনার ও আপনার পরিবারের জন্য রইল শান্তি, আনন্দ ও নিরাপদ যাত্রার শুভেচ্ছা। শুভেচ্ছান্তে, {business_name} 😊",
  },
  {
    id: "saraswati-puja",
    name: "Saraswati Puja / Basant Panchami",
    text_en:
      "Happy Saraswati Puja {customer_name}! 🙏 Warm wishes of wisdom, joy and safe riding from all of us at {business_name} 😊",
    text_bn:
      "শুভ সরস্বতী পূজা {customer_name}! 🙏 {business_name}-এর পক্ষ থেকে রইল আন্তরিক শুভেচ্ছা ও ভালোবাসা 😊",
  },
  {
    id: "custom",
    name: "Custom festival / greeting",
    text_en:
      "Warm festive wishes to you and your family, {customer_name}! 🎉 May your days be full of joy and safe rides. With love, {business_name} 🙏",
    text_bn:
      "নমস্কার {customer_name}, আপনাকে ও আপনার পরিবারকে জানাই উৎসবের আন্তরিক শুভেচ্ছা! 🎉 আনন্দে ও নিরাপদ যাত্রায় আপনার দিনগুলি ভরে উঠুক। শুভেচ্ছান্তে, {business_name} 🙏",
  },
];
