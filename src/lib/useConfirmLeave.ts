import { useNavigation, usePreventRemove } from 'expo-router';
import { Alert } from 'react-native';

/** While [unsaved], leaving the screen (Back, the back arrow, a gesture) asks first instead of silently losing work. */
export function useConfirmLeave(unsaved: boolean, title: string, message: string) {
  const navigation = useNavigation();
  usePreventRemove(unsaved, ({ data }) => {
    Alert.alert(title, message, [
      { text: 'Stay', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });
}
