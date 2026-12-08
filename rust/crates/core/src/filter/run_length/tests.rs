use super::{decode, RunLengthError};

#[test]
fn copies_literal_runs_of_one_and_128_bytes() {
    let literal: Vec<_> = (0..128).collect();
    let mut encoded = vec![0, 0xff, 127];
    encoded.extend_from_slice(&literal);
    encoded.push(128);
    let mut expected = vec![0xff];
    expected.extend_from_slice(&literal);
    assert_eq!(decode(&encoded, 129).unwrap(), expected);
}

#[test]
fn repeats_values_two_and_128_times() {
    let mut expected = vec![0x41; 2];
    expected.extend([0x80; 128]);
    assert_eq!(decode(&[255, 0x41, 129, 0x80, 128], 130).unwrap(), expected);
}

#[test]
fn reads_end_marker_only_at_a_run_boundary() {
    let encoded = [1, b'A', 0x80, 254, b'B', 128, 127];
    assert_eq!(decode(&encoded, 5).unwrap(), [b'A', 0x80, b'B', b'B', b'B']);
    assert_eq!(decode(&[128], 0).unwrap(), []);
}

#[test]
fn distinguishes_truncated_runs_from_a_missing_end_marker() {
    assert_eq!(
        decode(&[2, 0x80], 3),
        Err(RunLengthError::TruncatedLiteral {
            expected: 3,
            available: 1
        })
    );
    assert_eq!(decode(&[255], 2), Err(RunLengthError::MissingRepeatByte));
    for input in [&[][..], &[0, b'A'], &[254, 0x80]] {
        assert_eq!(decode(input, 3), Err(RunLengthError::MissingEndMarker));
    }
}

#[test]
fn enforces_the_cumulative_limit_before_appending_either_kind_of_run() {
    for encoded in [[0, b'A', 255, b'B', 128], [255, b'B', 0, b'A', 128]] {
        assert_eq!(
            decode(&encoded, 2),
            Err(RunLengthError::OutputLimitExceeded { limit: 2 })
        );
    }
    assert_eq!(
        decode(&[0, b'A', 128], 0),
        Err(RunLengthError::OutputLimitExceeded { limit: 0 })
    );
}
