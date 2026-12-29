import React, {useCallback, useEffect, useState} from 'react';
import {Alert, View} from 'react-native';
import {
  Button,
  Card,
  Dialog,
  Divider,
  List,
  Portal,
  Text,
  TextInput,
} from 'react-native-paper';
import {keepLocalCopy, pick, types} from '@react-native-documents/picker';
import LinearGradient from 'react-native-linear-gradient';
import {useTheme} from '../../hooks';
import {
  addKnowledge,
  clearOfflineIntelligence,
  deleteKnowledge,
  deleteMemory,
  importTextDocument,
  listKnowledge,
  listMemories,
  rebuildSemanticIndex,
  type KnowledgeRecord,
  type MemoryRecord,
} from '../../services/offlineIntelligence';
import {saveEmbeddingModel} from '../../services/offlineIntelligence/semanticRag';

export const OfflineKnowledgeManager: React.FC = () => {
  const theme = useTheme();
  const [knowledge, setKnowledge] = useState<KnowledgeRecord[]>([]);
  const [memories, setMemories] = useState<MemoryRecord[]>([]);
  const [visible, setVisible] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const [nextKnowledge, nextMemories] = await Promise.all([
      listKnowledge(),
      listMemories(),
    ]);
    setKnowledge(nextKnowledge.filter(item => item.active));
    setMemories(nextMemories);
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const importEmbeddingModel = async () => {
    try {
      const [model] = await pick({type: [types.allFiles]});
      if (!model) return;
      const [tokenizer] = await pick({type: [types.allFiles]});
      if (!tokenizer) return;
      if (
        !model.name?.toLowerCase().endsWith('.onnx') ||
        !tokenizer.name?.toLowerCase().includes('tokenizer')
      ) {
        Alert.alert(
          'Invalid files',
          'Choose an ONNX sentence-embedding model followed by its tokenizer.json file.',
        );
        return;
      }
      setBusy(true);
      const [modelCopy, tokenizerCopy] = await Promise.all([
        keepLocalCopy({
          files: [{uri: model.uri, fileName: 'sol-embedding-model.onnx'}],
          destination: 'cachesDirectory',
        }),
        keepLocalCopy({
          files: [{uri: tokenizer.uri, fileName: 'sol-tokenizer.json'}],
          destination: 'cachesDirectory',
        }),
      ]);
      if (
        modelCopy[0].status !== 'success' ||
        tokenizerCopy[0].status !== 'success'
      )
        throw new Error('Could not copy the selected model files.');
      await saveEmbeddingModel(
        modelCopy[0].localUri,
        tokenizerCopy[0].localUri,
      );
      await rebuildSemanticIndex();
      Alert.alert(
        'Semantic search enabled',
        'The local embedding model is ready and the knowledge base has been indexed.',
      );
    } catch (error: any) {
      if (error?.code !== 'OPERATION_CANCELED')
        Alert.alert('Model setup failed', String(error));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!content.trim()) {
      Alert.alert('Add knowledge', 'Enter information before saving.');
      return;
    }
    setBusy(true);
    try {
      await addKnowledge({title, content, kind: 'note'});
      setTitle('');
      setContent('');
      setVisible(false);
      await refresh();
      Alert.alert(
        'Saved',
        'Your information is stored locally and can be retrieved in future chats.',
      );
    } catch (error) {
      Alert.alert('Could not save', String(error));
    } finally {
      setBusy(false);
    }
  };

  const importDocument = async () => {
    try {
      const result = await pick({type: [types.allFiles]});
      const file = result[0];
      if (!file) return;
      const name = file.name || 'Imported document';
      if (!/\.(txt|md|markdown|json|csv|pdf|docx)$/i.test(name)) {
        Alert.alert(
          'Unsupported document',
          'Supported formats: PDF, DOCX, TXT, Markdown, JSON and CSV. Scanned PDFs require OCR and are not supported yet.',
        );
        return;
      }
      setBusy(true);
      const [copy] = await keepLocalCopy({
        files: [
          {uri: file.uri, fileName: name.replace(/[^a-zA-Z0-9._-]/g, '_')},
        ],
        destination: 'cachesDirectory',
      });
      if (copy.status !== 'success') throw new Error(copy.copyError);
      await importTextDocument(copy.localUri, name);
      await refresh();
      Alert.alert(
        'Imported',
        `${name} was added to your local knowledge base.`,
      );
    } catch (error: any) {
      if (error?.code !== 'OPERATION_CANCELED')
        Alert.alert('Import failed', String(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Card
        elevation={0}
        style={{
          marginHorizontal: 16,
          marginVertical: 8,
          overflow: 'hidden',
          borderRadius: 20,
          borderWidth: 1,
          borderColor: theme.colors.outlineVariant,
          backgroundColor: theme.colors.elevation.level1,
        }}>
        <LinearGradient
          colors={
            theme.dark
              ? ['#111735', '#21145A', '#102B62']
              : [theme.colors.primaryContainer, theme.colors.surface]
          }
          start={{x: 0, y: 0}}
          end={{x: 1, y: 1}}
          style={{paddingHorizontal: 16, paddingTop: 16, paddingBottom: 14}}>
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
            <View
              style={{
                width: 42,
                height: 42,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: theme.dark ? '#5634C8' : theme.colors.primary,
              }}>
              <Text style={{color: '#FFFFFF', fontSize: 22, fontWeight: '800'}}>
                ✦
              </Text>
            </View>
            <View style={{flex: 1}}>
              <Text
                variant="titleLarge"
                style={{
                  fontWeight: '800',
                  color: theme.dark ? '#FFFFFF' : theme.colors.onSurface,
                }}>
                Sol Intelligence
              </Text>
              <Text
                variant="bodySmall"
                style={{
                  color: theme.dark ? '#C7C9E8' : theme.colors.onSurfaceVariant,
                }}>
                Offline memory · personal knowledge
              </Text>
            </View>
          </View>
          <Text
            variant="bodySmall"
            style={{
              marginTop: 12,
              color: theme.dark ? '#D9DDF8' : theme.colors.onSurfaceVariant,
            }}>
            Your assistant can recall useful information across chats.
            Everything here stays on this device.
          </Text>
        </LinearGradient>
        <Card.Content style={{paddingTop: 14}}>
          <View style={{flexDirection: 'row', gap: 10, marginBottom: 12}}>
            <View
              style={{
                flex: 1,
                padding: 12,
                borderRadius: 14,
                backgroundColor: theme.colors.secondaryContainer,
              }}>
              <Text
                variant="headlineSmall"
                style={{
                  fontWeight: '800',
                  color: theme.colors.onSecondaryContainer,
                }}>
                {knowledge.length}
              </Text>
              <Text
                variant="labelSmall"
                style={{color: theme.colors.onSecondaryContainer}}>
                Knowledge records
              </Text>
            </View>
            <View
              style={{
                flex: 1,
                padding: 12,
                borderRadius: 14,
                backgroundColor: theme.colors.primaryContainer,
              }}>
              <Text
                variant="headlineSmall"
                style={{
                  fontWeight: '800',
                  color: theme.colors.onPrimaryContainer,
                }}>
                {memories.length}
              </Text>
              <Text
                variant="labelSmall"
                style={{color: theme.colors.onPrimaryContainer}}>
                Saved memories
              </Text>
            </View>
          </View>
          <Text variant="bodySmall">
            Useful first-person facts are remembered automatically. Import
            PDF/DOCX/TXT files or add notes. For true semantic retrieval,
            install a compatible ONNX sentence-embedding model and
            tokenizer.json; without it, keyword retrieval remains available.
          </Text>
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: 8,
              marginTop: 14,
            }}>
            <Button
              mode="contained"
              onPress={() => setVisible(true)}
              icon="plus">
              Add knowledge
            </Button>
            <Button
              mode="outlined"
              onPress={importDocument}
              icon="file-import"
              disabled={busy}>
              Import PDF / DOCX / TXT
            </Button>
            <Button
              mode="outlined"
              onPress={importEmbeddingModel}
              icon="brain"
              disabled={busy}>
              Set up semantic model
            </Button>
            <Button mode="text" onPress={refresh} icon="refresh">
              Refresh
            </Button>
            <Button
              mode="text"
              textColor="#B3261E"
              onPress={() =>
                Alert.alert(
                  'Clear offline data?',
                  'This permanently deletes saved knowledge and automatic memories. Chat history is not affected.',
                  [
                    {text: 'Cancel', style: 'cancel'},
                    {
                      text: 'Clear',
                      style: 'destructive',
                      onPress: async () => {
                        await clearOfflineIntelligence();
                        await refresh();
                      },
                    },
                  ],
                )
              }>
              Clear all
            </Button>
          </View>
          {knowledge.length > 0 && (
            <>
              <Divider style={{marginVertical: 12}} />
              <Text variant="titleSmall">Saved knowledge</Text>
              {knowledge.slice(0, 8).map(item => (
                <List.Item
                  key={item.id}
                  title={item.title}
                  description={`${item.source} · ${new Date(item.updatedAt).toLocaleDateString()}`}
                  right={() => (
                    <Button
                      compact
                      onPress={async () => {
                        await deleteKnowledge(item.id);
                        await refresh();
                      }}>
                      Delete
                    </Button>
                  )}
                />
              ))}
            </>
          )}
          {memories.length > 0 && (
            <>
              <Divider style={{marginVertical: 12}} />
              <Text variant="titleSmall">Automatic memories</Text>
              {memories.slice(0, 8).map(item => (
                <List.Item
                  key={item.id}
                  title={item.content}
                  description={`${item.category} · ${new Date(item.updatedAt).toLocaleDateString()}`}
                  right={() => (
                    <Button
                      compact
                      onPress={async () => {
                        await deleteMemory(item.id);
                        await refresh();
                      }}>
                      Delete
                    </Button>
                  )}
                />
              ))}
            </>
          )}
        </Card.Content>
      </Card>
      <Portal>
        <Dialog visible={visible} onDismiss={() => setVisible(false)}>
          <Dialog.Title>Add offline knowledge</Dialog.Title>
          <Dialog.Content>
            <TextInput
              label="Title (optional)"
              value={title}
              onChangeText={setTitle}
              style={{marginBottom: 12}}
            />
            <TextInput
              label="Information to remember"
              value={content}
              onChangeText={setContent}
              multiline
              numberOfLines={6}
            />
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setVisible(false)}>Cancel</Button>
            <Button loading={busy} disabled={busy} onPress={save}>
              Save locally
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </>
  );
};
export default OfflineKnowledgeManager;
