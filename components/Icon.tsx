import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

type IconName =
  | 'lightning'
  | 'personAdd'
  | 'cpu'
  | 'chevronRight'
  | 'chevronLeft'
  | 'copy'
  | 'qr'
  | 'search'
  | 'flag'
  | 'draw'
  | 'undo'
  | 'history'
  | 'crown'
  | 'sparkle'
  | 'handshake'
  | 'close'
  | 'clock'
  | 'bell'
  | 'share'
  | 'volumeOn'
  | 'volumeOff'
  | 'home'
  | 'user'
  | 'board'
  | 'play';

type Props = {
  name: IconName;
  size?: number;
  color?: string;
  filled?: boolean;
};

export function Icon({ name, size = 20, color = '#F0EAD6', filled = false }: Props) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none' as const };
  switch (name) {
    case 'lightning':
      return (
        <Svg {...common}>
          <Path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" fill={color} />
        </Svg>
      );
    case 'personAdd':
      return (
        <Svg {...common}>
          <Circle cx="10" cy="8" r="4" stroke={color} strokeWidth={2} />
          <Path d="M3 21c0-4 3-6 7-6" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Line x1="18" y1="8" x2="18" y2="16" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Line x1="14" y1="12" x2="22" y2="12" stroke={color} strokeWidth={2} strokeLinecap="round" />
        </Svg>
      );
    case 'cpu':
      return (
        <Svg {...common}>
          <Rect x="6" y="6" width="12" height="12" rx="2" stroke={color} strokeWidth={2} />
          <Rect x="10" y="10" width="4" height="4" stroke={color} strokeWidth={2} />
          <Line x1="9" y1="2" x2="9" y2="6" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Line x1="15" y1="2" x2="15" y2="6" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Line x1="9" y1="18" x2="9" y2="22" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Line x1="15" y1="18" x2="15" y2="22" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Line x1="2" y1="9" x2="6" y2="9" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Line x1="18" y1="9" x2="22" y2="9" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Line x1="2" y1="15" x2="6" y2="15" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Line x1="18" y1="15" x2="22" y2="15" stroke={color} strokeWidth={2} strokeLinecap="round" />
        </Svg>
      );
    case 'chevronRight':
      return (
        <Svg {...common}>
          <Path d="M9 5l7 7-7 7" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case 'chevronLeft':
      return (
        <Svg {...common}>
          <Path d="M15 5l-7 7 7 7" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case 'copy':
      return (
        <Svg {...common}>
          <Rect x="9" y="9" width="12" height="12" rx="2" stroke={color} strokeWidth={2} />
          <Path
            d="M6 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v2"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'qr':
      return (
        <Svg {...common}>
          <Rect x="3" y="3" width="7" height="7" stroke={color} strokeWidth={2} />
          <Rect x="14" y="3" width="7" height="7" stroke={color} strokeWidth={2} />
          <Rect x="3" y="14" width="7" height="7" stroke={color} strokeWidth={2} />
          <Rect x="14" y="14" width="3" height="3" fill={color} />
          <Rect x="18" y="18" width="3" height="3" fill={color} />
        </Svg>
      );
    case 'search':
      return (
        <Svg {...common}>
          <Circle cx="10" cy="10" r="6" stroke={color} strokeWidth={2} />
          <Line x1="20" y1="20" x2="15" y2="15" stroke={color} strokeWidth={2} strokeLinecap="round" />
        </Svg>
      );
    case 'flag':
      return (
        <Svg {...common}>
          <Line x1="5" y1="3" x2="5" y2="21" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Path d="M5 4h13l-3 4 3 4H5Z" fill={color} />
        </Svg>
      );
    case 'draw':
      return (
        <Svg {...common}>
          <Path d="M3 8c3-4 6 4 9 0s6-4 9 0" stroke={color} strokeWidth={2} strokeLinecap="round" fill="none" />
          <Path d="M3 16c3-4 6 4 9 0s6-4 9 0" stroke={color} strokeWidth={2} strokeLinecap="round" fill="none" />
        </Svg>
      );
    case 'undo':
      return (
        <Svg {...common}>
          <Path d="M7 8H3V4" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <Path
            d="M3 8c2.5-3.5 6.5-5 10-3.5a9 9 0 1 1-8 15.8"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            fill="none"
          />
        </Svg>
      );
    case 'history':
      return (
        <Svg {...common}>
          <Circle cx="12" cy="13" r="8" stroke={color} strokeWidth={2} />
          <Path d="M12 9v4l3 2" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <Path d="M5 5 3 3M3 3v3M3 3h3" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case 'crown': {
      const crownPath =
        'M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z';
      return (
        <Svg {...common}>
          {filled ? (
            <Path d={crownPath} fill={color} />
          ) : (
            <Path d={crownPath} stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          )}
          <Path d="M5 21h14" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
        </Svg>
      );
    }
    case 'handshake':
      return (
        <Svg {...common}>
          <Path d="m11 17 2 2a1 1 0 1 0 3-3" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <Path
            d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <Path d="m21 3 1 11h-2" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <Path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <Path d="M3 4h8" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </Svg>
      );
    case 'close':
      return (
        <Svg {...common}>
          <Path d="M18 6 6 18" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Path d="m6 6 12 12" stroke={color} strokeWidth={2} strokeLinecap="round" />
        </Svg>
      );
    case 'clock':
      return (
        <Svg {...common}>
          <Circle cx="12" cy="12" r="10" stroke={color} strokeWidth={2} />
          <Path d="M12 6v6l4 2" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </Svg>
      );
    case 'sparkle':
      return (
        <Svg {...common}>
          <Path
            d="M12 2c0 4-1 6-2 7s-3 2-7 2c4 0 6 1 7 2s2 3 2 7c0-4 1-6 2-7s3-2 7-2c-4 0-6-1-7-2s-2-3-2-7Z"
            fill={color}
          />
        </Svg>
      );
    case 'bell':
      return (
        <Svg {...common}>
          <Path
            d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <Path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" stroke={color} strokeWidth={2} strokeLinecap="round" fill="none" />
        </Svg>
      );
    case 'share':
      return (
        <Svg {...common}>
          <Circle cx="18" cy="5" r="3" stroke={color} strokeWidth={2} />
          <Circle cx="6" cy="12" r="3" stroke={color} strokeWidth={2} />
          <Circle cx="18" cy="19" r="3" stroke={color} strokeWidth={2} />
          <Line x1="8.59" y1="13.51" x2="15.42" y2="17.49" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Line x1="15.41" y1="6.51" x2="8.59" y2="10.49" stroke={color} strokeWidth={2} strokeLinecap="round" />
        </Svg>
      );
    case 'volumeOn':
      return (
        <Svg {...common}>
          <Path d="M11 5 6 9H2v6h4l5 4V5Z" stroke={color} strokeWidth={2} strokeLinejoin="round" fill="none" />
          <Path d="M15.54 8.46a5 5 0 0 1 0 7.07" stroke={color} strokeWidth={2} strokeLinecap="round" fill="none" />
          <Path d="M19.07 4.93a10 10 0 0 1 0 14.14" stroke={color} strokeWidth={2} strokeLinecap="round" fill="none" />
        </Svg>
      );
    case 'volumeOff':
      return (
        <Svg {...common}>
          <Path d="M11 5 6 9H2v6h4l5 4V5Z" stroke={color} strokeWidth={2} strokeLinejoin="round" fill="none" />
          <Line x1="22" y1="9" x2="16" y2="15" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Line x1="16" y1="9" x2="22" y2="15" stroke={color} strokeWidth={2} strokeLinecap="round" />
        </Svg>
      );
    case 'home':
      return (
        <Svg {...common}>
          <Path
            d="M3 11.2 12 4l9 7.2V20a1 1 0 0 1-1 1h-4.5v-6h-7v6H4a1 1 0 0 1-1-1v-8.8Z"
            stroke={color}
            strokeWidth={2}
            strokeLinejoin="round"
            fill={filled ? color : 'none'}
          />
        </Svg>
      );
    case 'user':
      return (
        <Svg {...common}>
          <Circle cx="12" cy="8" r="4" stroke={color} strokeWidth={2} fill={filled ? color : 'none'} />
          <Path
            d="M4 21c0-4 3.6-7 8-7s8 3 8 7"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            fill={filled ? color : 'none'}
          />
        </Svg>
      );
    case 'board':
      return (
        <Svg {...common}>
          <Rect x="3" y="3" width="18" height="18" rx="3" stroke={color} strokeWidth={2} />
          <Rect x="3" y="3" width="9" height="9" fill={color} />
          <Rect x="12" y="12" width="9" height="9" fill={color} />
        </Svg>
      );
    case 'play':
      return (
        <Svg {...common}>
          <Path d="M7 4.5v15l12-7.5-12-7.5Z" fill={color} />
        </Svg>
      );
    default:
      return null;
  }
}
