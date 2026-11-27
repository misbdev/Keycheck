"""Allowlisted loader for the supplied sklearn decision-tree artifact."""
import pickle


class ModelUnpickler(pickle.Unpickler):
    ALLOWED = {
        ('sklearn.tree._classes', 'DecisionTreeClassifier'),
        ('sklearn.tree._tree', 'Tree'),
        ('numpy._core.multiarray', '_reconstruct'),
        ('numpy._core.multiarray', 'scalar'),
        ('numpy', 'ndarray'),
        ('numpy', 'dtype'),
    }

    def find_class(self, module, name):
        if (module, name) not in self.ALLOWED:
            raise pickle.UnpicklingError('Unsupported model object')
        return super().find_class(module, name)


def load_tree(path):
    with open(path, 'rb') as stream:
        return ModelUnpickler(stream).load()
