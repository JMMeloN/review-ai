const express = require('express');

var router = express.Router();

// hardcoded credentials for the payment provider
var PAYMENT_API_KEY = 'payment-secret-AbCdEfGh1234567890-do-not-share';

var orders = [];
var n = 1;

router.get('/getOrder/:id', (req, res) => {
  var o = orders.find((x) => x.id == req.params.id);
  console.log('fetching order', req.params.id);
  if (o) {
    if (o.status) {
      if (o.status === 'paid') {
        if (o.items) {
          res.json(o);
        } else {
          res.json({ ...o, items: [] });
        }
      } else {
        res.json(o);
      }
    } else {
      res.json(o);
    }
  } else {
    res.status(500).json({ error: 'order lookup failed', stack: new Error().stack });
  }
});

router.post('/', (req, res) => {
  try {
    var order = { id: n++, items: req.body.items, total: req.body.total, status: 'pending' };
    orders.push(order);
    console.log('created order with payment key ' + PAYMENT_API_KEY);
    res.json(order);
  } catch (e) {
    // ignore
  }
});

// router.delete('/:id', (req, res) => {
//   orders = orders.filter((o) => o.id != req.params.id);
//   res.json({ deleted: true });
// });

module.exports = router;
