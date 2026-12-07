const MAX_DEPTH: u8 = 4;

fn read_varint(buf: &[u8], at: &mut usize) -> Option<u64> {
    let mut value = 0_u64;
    let mut shift = 0_u32;
    loop {
        let byte = *buf.get(*at)?;
        *at += 1;
        if shift >= 64 {
            return None;
        }
        value |= u64::from(byte & 0x7f) << shift;
        if byte & 0x80 == 0 {
            return Some(value);
        }
        shift += 7;
    }
}

pub fn byte_fields(buf: &[u8]) -> Vec<&[u8]> {
    let mut out = Vec::new();
    collect(buf, 0, &mut out);
    out
}

fn collect<'a>(buf: &'a [u8], depth: u8, out: &mut Vec<&'a [u8]>) {
    let mut at = 0;
    while at < buf.len() {
        let Some(key) = read_varint(buf, &mut at) else {
            return;
        };
        match key & 7 {
            0 => {
                if read_varint(buf, &mut at).is_none() {
                    return;
                }
            }
            1 => at += 8,
            5 => at += 4,
            2 => {
                let Some(len) = read_varint(buf, &mut at).and_then(|l| usize::try_from(l).ok())
                else {
                    return;
                };
                let Some(chunk) = at.checked_add(len).and_then(|end| buf.get(at..end)) else {
                    return;
                };
                out.push(chunk);
                if depth < MAX_DEPTH {
                    collect(chunk, depth + 1, out);
                }
                at += len;
            }
            _ => return,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn field(number: u8, bytes: &[u8]) -> Vec<u8> {
        let mut out = vec![(number << 3) | 2, u8::try_from(bytes.len()).unwrap()];
        out.extend_from_slice(bytes);
        out
    }

    #[test]
    fn finds_top_level_and_nested_strings() {
        let nested = field(3, b"INNER");
        let mut buf = vec![0x08, 0x96, 0x01];
        buf.extend(field(5, b"QUOTED"));
        buf.extend(field(9, &nested));
        let found = byte_fields(&buf);
        assert!(found.contains(&b"QUOTED".as_slice()));
        assert!(found.contains(&b"INNER".as_slice()));
    }

    #[test]
    fn stops_safely_on_broken_input() {
        assert!(byte_fields(&[0x2a, 0xff]).is_empty());
        assert!(byte_fields(&[0x2a, 0x10, b'a']).is_empty());
    }
}
