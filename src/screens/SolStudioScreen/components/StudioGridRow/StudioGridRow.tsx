import React from 'react';
import {View} from 'react-native';

import {SquareStudioCard} from '../SquareStudioCard';

import {styles} from './styles';

import type {StudioGridItem, StudioGridRowData} from '../../studioGridLayout';

interface StudioGridRowProps {
  row: StudioGridRowData;
  cardWidth: number;
  onStudioPress: (studio: StudioGridItem) => void;
}

export const StudioGridRow: React.FC<StudioGridRowProps> = ({
  row,
  cardWidth,
  onStudioPress,
}) => (
  <View style={styles.row}>
    {row.items.map(item => (
      <View key={item.id} style={[styles.cell, {width: cardWidth}]}>
        <SquareStudioCard studio={item} onPress={() => onStudioPress(item)} />
      </View>
    ))}
  </View>
);
