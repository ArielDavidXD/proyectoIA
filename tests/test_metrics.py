"""Pruebas de métricas con el ejemplo del informe (§3.5.2)."""
from src.metrics import dcg_at_n, ndcg_at_n, recall_at_n


def test_dcg_posiciones_empiezan_en_1():
    assert abs(dcg_at_n([1, 0, 0, 1]) - (1.0 + 1.0 / __import__("math").log2(5))) < 1e-9


def test_ejemplo_0_485_del_informe():
    recomendadas = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    relevantes = [1, 4, 20, 21, 22]  # 5 relevantes ocultas, aciertos en posiciones 1 y 4
    ndcg = ndcg_at_n(recomendadas, relevantes, 10)
    recall = recall_at_n(recomendadas, relevantes, 10)
    assert abs(ndcg - 0.485) < 0.0005, ndcg
    assert abs(recall - 0.40) < 1e-9


def test_ndcg_cero_y_uno():
    assert ndcg_at_n([0, 1, 2], [9], 10) == 0.0
    assert ndcg_at_n([7, 8], [7, 8], 10) == 1.0
