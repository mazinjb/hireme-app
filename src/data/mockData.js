export const VIDEO_SOURCES = [
  '8b19bbc6a16d5cf08f91b98f72438be0',
  'b85c9ebcfda3bf333f57f3400be726e1',
  '7b874288ab20fb7cb563452ca888a410',
  '5b6b9bc2891b4d7f6dc65bf3ff25b2b9',
  'cd494b408b397c2672e4e6ab69323ae7'
];

export const formatNumber = (num) => {
  if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
  if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
  if (num === undefined || num === null) return "0";
  return num.toString();
};

export const LATEST_VIDEOS = VIDEO_SOURCES.slice(0, 10).map((uid, index) => ({
  id: `v-${index}`,
  video_uid: uid,
  user: 'mazen_dev',
  avatar: 'https://i.pravatar.cc/150?u=' + uid,
  likes: Math.floor(Math.random() * 10000) + 500,
  comments: Math.floor(Math.random() * 500) + 10,
  saves: Math.floor(Math.random() * 2000) + 100,
  shares: Math.floor(Math.random() * 500) + 5,
  description: 'هذا النص هو مثال لوصف الفيديو المعروض، يمكنك وضع تفاصيل المكان أو محتوى الفيديو هنا. وإذا كان النص طويلاً جداً سيتم طيه ليتمكن المستخدم من النقر عليه وقراءة الباقي بكل سهولة. #السعودية #تطوير #رياكت_نيتيف'
}));
