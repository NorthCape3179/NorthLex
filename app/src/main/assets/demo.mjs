export const demoPack = {
  schemaVersion: 1,
  packId: 'word-pocket-demo',
  revision: 1,
  name: '随身示例词包',
  language: 'en',
  translationLanguage: 'zh-CN',
  words: [
    {
      id: 'address', word: 'address', unit: '阅读练习', importance: 2,
      senses: [{
        id: 'deal-with', partOfSpeech: 'verb', meaning: '处理，应对',
        phonetics: { 'en-US': '/əˈdres/' },
        examples: [
          { text: 'We need to address the problem before it gets worse.', translation: '我们得在问题恶化之前处理它。' },
          { text: 'The report offers several ways to address the shortage.', translation: '报告给出了应对短缺的几种办法。' }
        ]
      }]
    },
    {
      id: 'account', word: 'account', unit: '阅读练习',
      senses: [
        { id: 'make-up-a-share', partOfSpeech: 'verb', meaning: '占，占比', phrase: 'account for',
          examples: [{ text: 'Food and rent account for most of my monthly spending.', translation: '餐饮和房租占了我每月支出的大头。' }] },
        { id: 'explain', partOfSpeech: 'verb', meaning: '解释，说明', phrase: 'account for',
          examples: [{ text: 'How do you account for the difference?', translation: '你怎么解释这个差异？' }] }
      ]
    },
    {
      id: 'approach', word: 'approach', unit: '阅读练习',
      senses: [{ id: 'method', partOfSpeech: 'noun', meaning: '方法，途径',
        phonetics: { 'en-US': '/əˈproʊtʃ/' },
        examples: [{ text: 'The team tried a different approach to reduce food waste.', translation: '团队尝试了另一种方法来减少食物浪费。' }] }]
    },
    {
      id: 'maintain', word: 'maintain', unit: '阅读练习',
      senses: [{ id: 'keep', partOfSpeech: 'verb', meaning: '保持，维持',
        phonetics: { 'en-US': '/meɪnˈteɪn/' },
        examples: [{ text: 'It can be hard to maintain a regular sleep schedule during exams.', translation: '考试期间可能很难保持规律的作息。' }] }]
    },
    {
      id: 'allocate', word: 'allocate', unit: '常用表达',
      senses: [{ id: 'assign', partOfSpeech: 'verb', meaning: '分配，划拨',
        phonetics: { 'en-US': '/ˈæləkeɪt/' },
        examples: [{ text: 'We must allocate enough time for revision.', translation: '我们必须留出足够的时间复习。' }] }]
    },
    {
      id: 'claim', word: 'claim', unit: '常用表达',
      senses: [{ id: 'assert', partOfSpeech: 'verb', meaning: '声称，宣称',
        phonetics: { 'en-US': '/kleɪm/' },
        examples: [{ text: 'The authors claim that the effect lasts for weeks.', translation: '作者声称这种效果会持续数周。' }] }]
    },
    {
      id: 'available', word: 'available', unit: '常用表达',
      senses: [{ id: 'obtainable', partOfSpeech: 'adjective', meaning: '可用的，可获得的',
        phonetics: { 'en-US': '/əˈveɪləbəl/' },
        examples: [{ text: 'The reading materials are available online.', translation: '阅读材料可以在网上获取。' }] }]
    }
  ]
};
