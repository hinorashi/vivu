const options = Object.freeze({
  walk: Object.freeze([
    {
      id: null,
      label: 'Bất ngờ mỗi chuyến',
      description: 'Vi Vu chọn mẫu người khi bạn lên đường',
      color: '#789681'
    },
    {
      id: 'classic',
      label: 'Du khách cổ điển',
      description: 'Áo xanh, túi vai và nón rộng vành',
      color: '#7eafba'
    },
    {
      id: 'ao-dai',
      label: 'Áo dài',
      description: 'Áo hồng nhẹ, quần nền nã',
      color: '#ed9eae'
    },
    {
      id: 'boy-cap',
      label: 'Bạn nhỏ đội mũ',
      description: 'Áo gạch, quần xanh',
      color: '#c95745'
    },
    {
      id: 'boy-overalls',
      label: 'Bạn nhỏ yếm xanh',
      description: 'Áo vàng, yếm xanh',
      color: '#e8be62'
    },
    {
      id: 'girl-pigtails',
      label: 'Bé tóc đuôi sam',
      description: 'Áo hồng, váy xanh',
      color: '#f29c8f'
    },
    {
      id: 'girl-bob',
      label: 'Bé tóc ngắn',
      description: 'Váy vàng dịu',
      color: '#edc66d'
    },
    {
      id: 'young-man-street',
      label: 'Bạn trẻ năng động',
      description: 'Áo tối, kính râm',
      color: '#343f49'
    },
    {
      id: 'young-man-casual',
      label: 'Bạn trẻ ba lô',
      description: 'Áo xanh, đeo tai nghe',
      color: '#62a09b'
    },
    {
      id: 'young-woman-skirt',
      label: 'Bạn gái đi chơi',
      description: 'Áo tím, váy và túi xách',
      color: '#b9a2c9'
    },
    {
      id: 'young-woman-jeans',
      label: 'Bạn gái đuôi ngựa',
      description: 'Áo nâu, quần jean',
      color: '#cf815b'
    },
    {
      id: 'elder-man',
      label: 'Bác đi dạo',
      description: 'Áo ghi lê và kính',
      color: '#b3a38b'
    },
    {
      id: 'elder-woman',
      label: 'Cô đi dạo',
      description: 'Tóc bạc, khăn tím',
      color: '#997b9d'
    },
    {
      id: 'soldier',
      label: 'Chiến sĩ',
      description: 'Trang phục rằn ri xanh',
      color: '#64774c'
    },
    {
      id: 'doctor',
      label: 'Bác sĩ',
      description: 'Áo trắng, đồng phục xanh',
      color: '#719a96'
    },
    {
      id: 'farmer',
      label: 'Bác nông dân',
      description: 'Áo đất, nón lá',
      color: '#967152'
    },
    {
      id: 'poly-adventurer',
      label: 'Nhà thám hiểm',
      description: 'Tây ba-lô đúng nghĩa đen',
      color: '#5d8068'
    },
    {
      id: 'poly-swat',
      label: 'Đội an ninh',
      description: 'Cool ngầu, mặc đồ đen',
      color: '#3f5e58'
    },
    {
      id: 'poly-business-man',
      label: 'Doanh nhân',
      description: 'Lịch sự, chỉn chu',
      color: '#526a78'
    },
    {
      id: 'poly-witch',
      label: 'Phù thủy',
      description: 'Mũ nhọn, áo choàng',
      color: '#6c5b7b'
    }
  ]),
  fly: Object.freeze([
    {
      id: null,
      label: 'Bất ngờ mỗi chuyến',
      description: 'Vi Vu chọn máy bay khi bạn cất cánh',
      color: '#789681'
    },
    {
      id: 'classic',
      label: 'Máy bay cổ điển',
      description: 'Thân đỏ, cánh vàng',
      color: '#d75b3f'
    },
    {
      id: 'sunbird',
      label: 'Chim mặt trời',
      description: 'Thân vàng, cánh xanh',
      color: '#e6a83f'
    },
    {
      id: 'biplane',
      label: 'Máy bay hai tầng cánh',
      description: 'Thân xanh, cánh nâu',
      color: '#5f7e64'
    }
  ])
});

export const tourModelOptions = Object.freeze(
  Object.fromEntries(
    Object.entries(options).map(([mode, values]) => [
      mode,
      Object.freeze(values.map(value => Object.freeze({ ...value })))
    ])
  )
);

export function tourModelVariants(mode) {
  return (tourModelOptions[mode] ?? [])
    .map(option => option.id)
    .filter(Boolean);
}

export function normalizeTourActorVariant(mode, value) {
  const clean = typeof value === 'string' ? value.trim() : '';
  return tourModelVariants(mode).includes(clean) ? clean : null;
}
