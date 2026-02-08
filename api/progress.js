// api/progress.js - Vercel原生Serverless函数格式
import Jimp from 'jimp';
import dayjs from 'dayjs';

// 圆点样式配置
const DOT_CONFIG = {
  size: 16,
  margin: 8,
  maxWidth: 1200,
  colors: {
    past: '#ffffff',
    current: '#ff7d00',
    future: '#cccccc'
  }
};

// 十六进制颜色转Jimp兼容格式
function hexToRgb(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return Jimp.rgbaToInt(r, g, b, 255);
}

// Vercel原生函数入口（核心：导出default fetch函数）
export default async function handler(request) {
  try {
    const url = new URL(request.url);
    const startDate = url.searchParams.get('startDate');
    const endDate = url.searchParams.get('endDate');
    const viewType = url.searchParams.get('viewType');
    let timeUnits = [];
    const today = dayjs().format('YYYY-MM-DD');

    // 1. 模式判断：自定义日期 / 年度进度
    if (startDate && endDate) {
      const start = dayjs(startDate, 'YYYYMMDD');
      const end = dayjs(endDate, 'YYYYMMDD');
      if (!start.isValid() || !end.isValid() || end.isBefore(start)) {
        throw new Error('日期参数错误（格式：YYYYMMDD）');
      }
      let current = start;
      while (current.isBefore(end) || current.isSame(end)) {
        const dateStr = current.format('YYYY-MM-DD');
        timeUnits.push(dateStr === today ? 'current' : dayjs(dateStr).isBefore(today) ? 'past' : 'future');
        current = current.add(1, 'day');
      }
    } else if (viewType) {
      const yearStart = dayjs().startOf('year');
      const yearEnd = dayjs().endOf('year');
      if (viewType === 'day') {
        let current = yearStart;
        while (current.isBefore(yearEnd) || current.isSame(yearEnd)) {
          const dateStr = current.format('YYYY-MM-DD');
          timeUnits.push(dateStr === today ? 'current' : dayjs(dateStr).isBefore(today) ? 'past' : 'future');
          current = current.add(1, 'day');
        }
      } else if (viewType === 'week') {
        let current = yearStart;
        const currentWeek = dayjs().week();
        let weekIndex = 1;
        while (current.isBefore(yearEnd) || current.isSame(yearEnd)) {
          timeUnits.push(weekIndex === currentWeek ? 'current' : (weekIndex < currentWeek ? 'past' : 'future'));
          current = current.add(1, 'week');
          weekIndex++;
        }
      } else {
        throw new Error('viewType仅支持day/week');
      }
    } else {
      throw new Error('请传入有效参数：startDate+endDate（YYYYMMDD） 或 viewType（day/week）');
    }

    // 2. 计算画布尺寸
    const { size, margin, maxWidth } = DOT_CONFIG;
    const dotTotalSize = size + margin;
    const dotsPerRow = Math.floor(maxWidth / dotTotalSize);
    const totalRows = Math.ceil(timeUnits.length / dotsPerRow);
    const canvasWidth = Math.min(timeUnits.length * dotTotalSize, maxWidth);
    const canvasHeight = totalRows * dotTotalSize;

    // 3. 创建图片
    const image = await Jimp.create(canvasWidth, canvasHeight, 0xf5f5f5ff);
    const colorMap = {
      past: hexToRgb(DOT_CONFIG.colors.past),
      current: hexToRgb(DOT_CONFIG.colors.current),
      future: hexToRgb(DOT_CONFIG.colors.future)
    };

    // 4. 绘制圆点
    timeUnits.forEach((status, index) => {
      const row = Math.floor(index / dotsPerRow);
      const col = index % dotsPerRow;
      const x = col * dotTotalSize + margin / 2;
      const y = row * dotTotalSize + margin / 2;

      // 绘制实心圆
      for (let dx = 0; dx < size; dx++) {
        for (let dy = 0; dy < size; dy++) {
          const cx = dx - size / 2;
          const cy = dy - size / 2;
          if (cx * cx + cy * cy <= (size / 2) * (size / 2)) {
            image.setPixelColor(colorMap[status], x + dx, y + dy);
          }
        }
      }
      // 已过去圆点加边框
      if (status === 'past') {
        const borderColor = hexToRgb('#cccccc');
        for (let dx = 0; dx < size; dx++) {
          for (let dy = 0; dy < size; dy++) {
            const cx = dx - size / 2;
            const cy = dy - size / 2;
            const dist = cx * cx + cy * cy;
            const r = size / 2;
            if (dist >= (r - 1) * (r - 1) && dist <= r * r) {
              image.setPixelColor(borderColor, x + dx, y + dy);
            }
          }
        }
      }
    });

    // 5. 返回图片流（Vercel原生Response格式）
    const buffer = await image.getBufferAsync(Jimp.MIME_PNG);
    return new Response(buffer, {
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'no-cache'
      }
    });

  } catch (error) {
    // 返回错误信息
    return new Response(`错误：${error.message}`, {
      status: 400,
      headers: { 'Content-Type': 'text/plain' }
    });
  }
}