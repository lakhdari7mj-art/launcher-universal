//! Lecture du format texte de Valve (.vdf, .acf).

#[derive(Debug, PartialEq)]
pub enum Value {
    Text(String),
    Map(Vec<(String, Value)>),
}

impl Value {
    /// Les clés de Steam changent de casse selon les versions.
    pub fn get(&self, key: &str) -> Option<&Value> {
        match self {
            Value::Map(entries) => entries.iter().find(|(k, _)| k.eq_ignore_ascii_case(key)).map(|(_, v)| v),
            Value::Text(_) => None,
        }
    }

    pub fn path(&self, keys: &[&str]) -> Option<&Value> {
        keys.iter().try_fold(self, |value, key| value.get(key))
    }

    pub fn text(&self, key: &str) -> Option<&str> {
        match self.get(key)? {
            Value::Text(t) => Some(t),
            Value::Map(_) => None,
        }
    }

    pub fn number(&self, key: &str) -> Option<u64> {
        self.text(key)?.trim().parse().ok()
    }

    pub fn entries(&self) -> &[(String, Value)] {
        match self {
            Value::Map(entries) => entries,
            Value::Text(_) => &[],
        }
    }
}

enum Token {
    Text(String),
    Open,
    Close,
}

fn tokens(input: &str) -> Vec<Token> {
    let mut out = Vec::new();
    let mut chars = input.chars().peekable();
    while let Some(c) = chars.next() {
        match c {
            '{' => out.push(Token::Open),
            '}' => out.push(Token::Close),
            '"' => {
                let mut text = String::new();
                while let Some(c) = chars.next() {
                    match c {
                        '"' => break,
                        '\\' => match chars.next() {
                            Some('n') => text.push('\n'),
                            Some('t') => text.push('\t'),
                            Some(other) => text.push(other),
                            None => break,
                        },
                        other => text.push(other),
                    }
                }
                out.push(Token::Text(text));
            }
            '/' if chars.peek() == Some(&'/') => while chars.next().is_some_and(|c| c != '\n') {},
            _ => {}
        }
    }
    out
}

/// Un fichier abîmé donne ce qui a pu être lu, jamais une erreur.
pub fn parse(input: &str) -> Value {
    let mut stack: Vec<(String, Vec<(String, Value)>)> = vec![(String::new(), Vec::new())];
    let mut key: Option<String> = None;
    for token in tokens(input) {
        match token {
            Token::Text(text) => match key.take() {
                None => key = Some(text),
                Some(k) => stack.last_mut().unwrap().1.push((k, Value::Text(text))),
            },
            Token::Open => stack.push((key.take().unwrap_or_default(), Vec::new())),
            Token::Close => {
                key = None;
                if stack.len() > 1 {
                    let (name, map) = stack.pop().unwrap();
                    stack.last_mut().unwrap().1.push((name, Value::Map(map)));
                }
            }
        }
    }
    while stack.len() > 1 {
        let (name, map) = stack.pop().unwrap();
        stack.last_mut().unwrap().1.push((name, Value::Map(map)));
    }
    Value::Map(stack.pop().unwrap().1)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_nested_maps_and_escaped_paths() {
        let v = parse("\"libraryfolders\"\n{\n // note\n \"0\" { \"path\" \"C:\\\\Program Files\\\\Steam\" }\n}");
        let folder = v.path(&["LibraryFolders", "0"]).unwrap();
        assert_eq!(folder.text("path"), Some("C:\\Program Files\\Steam"));
    }

    #[test]
    fn survives_a_truncated_file() {
        assert_eq!(parse("\"a\" { \"b\" \"1\" \"c\"").path(&["a"]).unwrap().number("b"), Some(1));
        parse("}}}{");
    }
}
