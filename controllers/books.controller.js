import { StatusCodes } from "http-status-codes";
import db from "../db.js";
import { BOOK_POLICY } from "../utils/constants.js";

const buildBookFilter = (category_id, isNew) => {
  // WHERE문 생성
  let whereSql = " WHERE 1=1";
  let values = [];

  if (category_id) {
    whereSql += " AND category_id=?";
    values.push(Number(category_id));
  }

  if (isNew) {
    whereSql += ` AND published_date >= NOW() - INTERVAL ${BOOK_POLICY.NEW_BOOK_DAYS} DAY`;
  }

  return { whereSql, values };
};

export const allBooks = async (req, res) => {
  const {
    category_id,
    page = BOOK_POLICY.DEFAULT_BOOK_PAGE,
    limit = BOOK_POLICY.DEFAULT_PAGE_LIMIT,
  } = req.query;
  const isNew = req.query.new === "1";

  const pageNum = Number(page);
  const limitNum = Number(limit);
  if (isNaN(pageNum) || isNaN(limitNum)) {
    return res.status(StatusCodes.BAD_REQUEST).end();
  }

  try {
    const { whereSql, values } = buildBookFilter(category_id, isNew);

    // 페이지네이션을 위한 총 도서 개수 반환
    let sql = `SELECT COUNT(*) AS totalCount FROM books`;
    sql += whereSql;

    const [rows] = await db.query(sql, values);
    const totalCount = Number(rows[0].totalCount);
    const totalPage = Math.ceil(totalCount / limitNum) || 1;

    sql = `
      SELECT
        id,
        title,
        image_id AS imageId,
        category_id AS categoryId,
        summary,
        author,
        price,
        (SELECT COUNT(*) FROM book_likes WHERE book_id=id) AS likes,
        published_date AS publishedDate
      FROM
        books`;

    sql += whereSql;
    sql += ` ORDER BY published_date DESC LIMIT ? OFFSET ?`;

    const [books] = await db.query(sql, [
      ...values,
      limitNum,
      (pageNum - 1) * limitNum,
    ]);

    return res.status(StatusCodes.OK).json({
      books,
      pagination: { totalCount, totalPage, currentPage: pageNum },
    });
  } catch (e) {
    console.log(e);
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).end();
  }
};

export const bookDetail = async (req, res) => {
  const bookId = Number(req.params.bookId); // parseInt: 123ABC -> 123
  if (isNaN(bookId)) {
    // 숫자 ID가 아님
    return res.status(StatusCodes.BAD_REQUEST).json("올바른 ID 입력");
  }

  // const userId = req.headers.authorization;
  const userId = 4;
  if (!userId) {
    return res.status(StatusCodes.UNAUTHORIZED).end();
  }

  try {
    const sql = `
      SELECT
        books.id,
        title,
        category_id AS categoryId,
        category_name AS categoryName,
        form,
        isbn,
        summary,
        detail,
        author,
        pages,
        contents,
        price,
        (SELECT COUNT(book_id) FROM book_likes WHERE book_id=books.id) AS likes,
        (SELECT COUNT(book_id) FROM book_likes WHERE book_id=books.id AND user_id=?) AS isLiked,
        published_date AS publishedDate
      FROM
        books
        LEFT JOIN category ON books.category_id = category.id
      WHERE
        books.id = ?`;
    const [rows] = await db.query(sql, [userId, bookId]);

    return res.status(StatusCodes.OK).json(rows[0]);
  } catch (e) {
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json(e);
  }
};
