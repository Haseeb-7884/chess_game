import { Dimensions } from 'react-native';

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
export const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

const { width: SCREEN_WIDTH } = Dimensions.get('window');
export const BOARD_SIZE = Math.min(SCREEN_WIDTH - 32, 400);
export const SQUARE_SIZE = BOARD_SIZE / 8;
