//! 辞書や配列から借りた値の参照解決。

use std::rc::Rc;

use super::{error::ResolveError, ObjectResolver};
use crate::object::PdfObject;

/// 直値は元の場所から借り、間接参照の解決結果はキャッシュから外れても保持する。
pub(crate) enum ResolvedValue<'value> {
    Direct(&'value PdfObject),
    Indirect(Rc<PdfObject>),
}

impl ResolvedValue<'_> {
    pub(crate) fn object(&self) -> &PdfObject {
        match self {
            Self::Direct(object) => object,
            Self::Indirect(object) => object,
        }
    }
}

impl ObjectResolver<'_> {
    /// 直値を複製せず、間接参照だけを辿る。参照解決の失敗はそのまま返す。
    /// 解決先の null を欠落とみなすかは読み取り側が判断する。
    pub(crate) fn resolve_borrowed<'value>(
        &mut self,
        value: &'value PdfObject,
    ) -> Result<ResolvedValue<'value>, ResolveError> {
        match value {
            PdfObject::Reference(reference) => {
                self.resolve(*reference).map(ResolvedValue::Indirect)
            }
            direct => Ok(ResolvedValue::Direct(direct)),
        }
    }
}
