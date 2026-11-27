import unittest
from fastapi.testclient import TestClient
from app import app


class ApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        cls.client.__enter__()

    @classmethod
    def tearDownClass(cls):
        cls.client.__exit__(None, None, None)

    def test_real_artifacts_all_labels(self):
        for password, expected in [('cat12', 'Weak'), ('Garden42!', 'Medium'), ('River!Cloud7Moss#26', 'Strong')]:
            with self.subTest(expected=expected):
                result = self.client.post('/api/check', json={'password': password})
                self.assertEqual(result.status_code, 200)
                self.assertEqual(result.json()['strength'], expected)
                self.assertNotIn(password, result.text)
                self.assertEqual(result.headers['cache-control'], 'no-store')

    def test_invalid_input(self):
        for password in ['', None, 7, {}, 'a'*257, 'é', 'a\n']:
            result = self.client.post('/api/check', json={'password': password})
            self.assertEqual(result.status_code, 400)
        self.assertEqual(self.client.post('/api/check', content='{' , headers={'Content-Type': 'application/json'}).status_code, 400)
        self.assertEqual(self.client.post('/api/check', json={'password':'a'*4100}).status_code, 413)

    def test_request_boundaries(self):
        self.assertEqual(self.client.post('/api/check', json={'password':'cat12'}, headers={'Origin':'https://other.test'}).status_code, 403)
        self.assertEqual(self.client.post('/api/check', content='password=x').status_code, 415)
        self.assertEqual(self.client.get('/api/health').json()['models'], ['h5', 'pkl'])
        self.assertEqual(self.client.get('/').status_code, 200)


if __name__ == '__main__':
    unittest.main()
