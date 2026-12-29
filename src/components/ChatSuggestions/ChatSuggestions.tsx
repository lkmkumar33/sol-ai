import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

import {useTheme} from '../../hooks';

export const SUGGESTIONS = [
  {label: 'Tenses', prompt: 'Explain English tenses in simple words.'},
  {label: 'Articles', prompt: 'When do I use a, an and the?'},
  {label: 'Prepositions', prompt: 'Teach me in, on and at with examples.'},
  {label: 'Practice', prompt: 'Practise a short English conversation with me.'},
];

/** One-tap starters shown in an empty chat once a model is ready. */
export const ChatSuggestions: React.FC<{
  onPick: (prompt: string) => void;
}> = ({onPick}) => {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      {SUGGESTIONS.map(item => (
        <Pressable
          key={item.label}
          accessibilityRole="button"
          testID={`suggestion-${item.label}`}
          onPress={() => onPick(item.prompt)}
          style={[
            styles.chip,
            {
              backgroundColor: theme.colors.primaryContainer,
              borderColor: theme.colors.primary,
            },
          ]}>
          <Text style={{color: theme.colors.onPrimaryContainer}}>
            {item.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
    // The chat list is inverted: this lifts the chips above the input bar.
    marginBottom: 8,
  },
  chip: {
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
});
